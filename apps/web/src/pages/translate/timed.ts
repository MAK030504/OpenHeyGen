import { captions, paintCaptions, type Cue } from '../../modules/clipping/segments.ts';
import type { Media } from '../../modules/common/files.tsx';
import { parseScript } from '../common/script-text.ts';
export function readTimed(text: string, name: string, duration: number) {
  const timed = /\.(srt|vtt)$/i.test(name) || text.includes('-->');
  let rows: Cue[] = [];
  if (timed) rows = captions(text);
  else {
    const lines = parseScript(text, name);
    const length = lines.reduce((n, s) => n + s.length, 0);
    let cursor = 0;
    rows = lines.map((s) => {
      const start = cursor;
      cursor += (s.length / length) * duration;
      return { text: s, start, end: Math.min(cursor, duration) };
    });
  }
  if (!rows.length || rows.length > 1000 || rows.some((c) => !c.text || c.start >= duration || c.end > duration + 0.15))
    throw Error('Use 1 to 1,000 nonempty cues within the video duration.');
  return rows;
}
export function subtitles(cues: Cue[], vtt: boolean) {
  const time = (s: number) => {
    const ms = Math.round(s * 1000);
    return (
      [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
        .map((v) => String(v).padStart(2, '0'))
        .join(':') +
      (vtt ? '.' : ',') +
      String(ms % 1000).padStart(3, '0')
    );
  };
  return (
    (vtt ? 'WEBVTT\n\n' : '') +
    cues.map((c, i) => `${i + 1}\n${time(c.start)} --> ${time(c.end)}\n${c.text.trim().replace(/\s*\n\s*/g, ' ')}`).join('\n\n') +
    '\n'
  );
}
export async function dub(media: Media, cues: Cue[], rendered: AudioBuffer, signal: AbortSignal, tick: (n: number) => void, captionsOn: boolean) {
  const {
    Input,
    BlobSource,
    ALL_FORMATS,
    Output,
    BufferTarget,
    WebMOutputFormat,
    CanvasSource,
    AudioBufferSource,
    VideoSampleSink,
    QUALITY_HIGH,
  } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(media.blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw Error('Cannot decode this video.');
    const surface = document.createElement('canvas');
    surface.width = media.width;
    surface.height = media.height;
    const g = surface.getContext('2d')!,
      paint = paintCaptions(cues, captionsOn ? 1 : 0, 0);
    const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
    const v = new CanvasSource(surface, { codec: 'vp9', bitrate: QUALITY_HIGH }),
      a = new AudioBufferSource({ codec: 'opus', bitrate: 128000 });
    output.addVideoTrack(v);
    output.addAudioTrack(a);
    await output.start();
    async function frames() {
      const start = await track!.getFirstTimestamp();
      for await (const frame of new VideoSampleSink(track!).samples()) {
        try {
          signal.throwIfAborted();
          const t = frame.timestamp - start;
          frame.draw(g, 0, 0, surface.width, surface.height);
          paint(g, t);
          await v.add(t, frame.duration);
          tick(0.5 + (0.5 * t) / media.seconds);
        } finally {
          frame.close();
        }
      }
      v.close();
    }
    try {
      await Promise.all([frames(), a.add(rendered).then(() => a.close())]);
      await output.finalize();
    } catch (e) {
      await output.cancel();
      throw e;
    }
    return new Blob([output.target.buffer!], { type: 'video/webm' });
  } finally {
    input.dispose();
  }
}
