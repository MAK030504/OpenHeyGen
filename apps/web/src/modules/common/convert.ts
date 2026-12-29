import type { Media } from './files.tsx';
type Paint = (ctx: CanvasRenderingContext2D, time: number) => void;
export interface Params {
  width: number;
  height: number;
  start?: number;
  end?: number;
  rate?: number;
  slow?: number;
  filter?: string;
  mp4?: boolean;
  paint?: Paint;
}
export function dimensions(m: Pick<Media, 'width' | 'height'>, size: string) {
  const longest =
    ({ '4K': 3840, '8K': 7680, '1080p': 1920 } as Record<string, number>)[size] ?? Math.max(m.width, m.height);
  const scale = longest / Math.max(m.width, m.height);
  const even = (n: number) => 2 * Math.max(1, Math.round((n * scale) / 2));
  return { width: even(m.width), height: even(m.height) };
}
export function canvas(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}
export async function enlarge(m: Media, size: string, index: number, sharp: number, signal: AbortSignal) {
  const { default: pica } = await import('pica');
  const { width, height } = dimensions(m, size);
  const image = await createImageBitmap(m.blob),
    target = canvas(width, height),
    source = canvas(m.width, m.height);
  source.getContext('2d')!.drawImage(image, 0, 0);
  image.close();
  signal.throwIfAborted();
  // Pica's generated worker can hang under the production browser policy. Keep the WASM and JS backends.
  const resize = pica({ features: ['wasm', 'js'] });
  await resize.resize(source, target, {
    filter: index === 0 ? 'lanczos3' : index === 1 ? 'hamming' : 'mks2013',
    unsharpAmount: (sharp - 1) * 40,
    unsharpRadius: 1,
    unsharpThreshold: 3,
  });
  signal.throwIfAborted();
  return resize.toBlob(target, 'image/png');
}
export async function convert(media: Media, p: Params, signal: AbortSignal, progress: (n: number) => void) {
  const {
    Input,
    Output,
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    WebMOutputFormat,
    Mp4OutputFormat,
    Conversion,
    VideoSample,
    QUALITY_HIGH,
  } = await import('mediabunny');
  const { width, height, slow = 1 } = p;
  if (width * height > 3840 * 2160) throw Error('Choose 4K or smaller for video.');
  if (!window.VideoEncoder) throw Error('Use a browser supporting WebCodecs over HTTPS or localhost.');
  const input = new Input({ source: new BlobSource(media.blob), formats: ALL_FORMATS });
  const output = new Output({
    format: p.mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const surface = canvas(width, height),
    g = surface.getContext('2d')!;
  try {
    const job = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      trim: { start: p.start ?? 0, end: p.end },
      tags: {},
      video: {
        width,
        height,
        fit: 'cover',
        frameRate: p.rate,
        bitrate: QUALITY_HIGH,
        process: (sample) => {
          g.save();
          g.filter = p.filter || 'none';
          sample.draw(g, 0, 0, width, height);
          g.restore();
          p.paint?.(g, sample.timestamp);
          return new VideoSample(surface, { timestamp: sample.timestamp * slow, duration: sample.duration * slow });
        },
      },
      audio: slow === 1 ? {} : { discard: true },
    });
    if (
      !job.isValid ||
      job.discardedTracks.some((d) => d.track.isVideoTrack() || (slow === 1 && d.track.isAudioTrack()))
    )
      throw Error('Cannot encode this clip. Try another resolution or MP4 input.');
    job.onProgress = progress;
    signal.throwIfAborted();
    const stop = () => void job.cancel();
    signal.addEventListener('abort', stop, { once: true });
    try {
      await job.execute();
    } finally {
      signal.removeEventListener('abort', stop);
    }
    signal.throwIfAborted();
    return new Blob([output.target.buffer!], { type: p.mp4 ? 'video/mp4' : 'video/webm' });
  } finally {
    input.dispose();
  }
}
export async function movie(
  width: number,
  height: number,
  seconds: number,
  paint: (ctx: CanvasRenderingContext2D, time: number) => void | Promise<void>,
  signal: AbortSignal,
  progress: (n: number) => void,
  options: { audio?: AudioBuffer; mp4?: boolean } = {},
) {
  if (!window.VideoEncoder) throw Error('Use a browser supporting WebCodecs over HTTPS or localhost.');
  const { Output, WebMOutputFormat, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, QUALITY_HIGH } =
    await import('mediabunny');
  const c = canvas(width, height),
    g = c.getContext('2d')!;
  const output = new Output({
    format: options.mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(c, { codec: options.mp4 ? 'avc' : 'vp9', bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: 24 });
  const sound = options.audio ? new AudioBufferSource({ codec: options.mp4 ? 'aac' : 'opus', bitrate: 128000 }) : null;
  if (sound) output.addAudioTrack(sound);
  await output.start();
  async function frames() {
    for (let i = 0; i < seconds * 24; i++) {
      signal.throwIfAborted();
      await paint(g, i / (seconds * 24));
      await source.add(i / 24, Math.min(1 / 24, seconds - i / 24));
      progress(i / (seconds * 24));
    }
    source.close();
  }
  try {
    await Promise.all([
      frames(),
      sound && options.audio ? sound.add(options.audio).then(() => sound.close()) : undefined,
    ]);
    signal.throwIfAborted();
    await output.finalize();
    return new Blob([output.target.buffer!], { type: options.mp4 ? 'video/mp4' : 'video/webm' });
  } catch (e) {
    await output.cancel();
    throw e;
  }
}
