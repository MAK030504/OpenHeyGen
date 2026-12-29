import { encodeFrames } from './media-export.ts';
import { cutSound, inputTracks, withFrames } from './media-input.ts';
import { trimTimes } from './media-times.ts';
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
  /** Fraction along each cropped axis, matching the preview's CSS object-position. */
  position?: {x:number; y:number};
  mp4?: boolean;
  paint?: Paint;
  /** Overlay changes in seconds on the same clock as paint, for variable-rate exports. */
  paintTimes?: readonly number[];
  replaceAudio?: AudioBuffer;
}
export function dimensions(m: Pick<Media, 'width' | 'height'>, size: string) {
  if (size === 'Original size') return { width: m.width, height: m.height };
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
  signal.throwIfAborted();
  const { width, height } = dimensions(m, size);
  const image = await createImageBitmap(m.blob),
    target = canvas(width, height),
    source = canvas(m.width, m.height);
  source.getContext('2d')!.drawImage(image, 0, 0);
  image.close();
  signal.throwIfAborted();
  // Pica's generated worker can hang under the production browser policy. Keep the WASM and JS backends.
  const resize = pica({ features: ['wasm', 'js'] });
  let cancel: () => void;
  const cancelToken = new Promise<never>((_, reject) => { cancel = () => reject(signal.reason); });
  signal.addEventListener('abort', cancel!, { once: true });
  try {
    await resize.resize(source, target, {
      filter: index === 0 ? 'lanczos3' : index === 1 ? 'hamming' : 'mks2013',
      unsharpAmount: (sharp - 1) * 40,
      unsharpRadius: 1,
      unsharpThreshold: 3,
      cancelToken,
    });
  } finally {
    signal.removeEventListener('abort', cancel!);
  }
  signal.throwIfAborted();
  return resize.toBlob(target, 'image/png');
}
function withPaintTimes(frames: number[] | undefined, events: readonly number[], total: number, slow: number) {
  // WebM uses millisecond ticks. When a cue and a frame share a tick, sample at the cue boundary.
  const times = new Map<number,number>();
  if (frames) {
    for (const t of frames) times.set(Math.round(t*1000), t);
  } else {
    for (let i=0; i<total*30/slow; i++) {
      const t = i*slow/30;
      times.set(Math.round(t*1000), t);
    }
  }
  for (const event of events) {
    const t = event*slow, ms = Math.round(t*1000);
    if (t >= 0 && ms < Math.round(total*1000)) times.set(ms,t);
  }
  return [...times.values()].sort((a,b)=>a-b);
}

export async function convert(media: Media, p: Params, signal: AbortSignal, progress: (n: number) => void) {
  const { width, height, slow = 1, start = 0, end = media.seconds } = p;
  if (width * height > 3840 * 2160) throw Error('Choose 4K or smaller for video.');
  if (!(start >= 0 && end > start && end <= media.seconds+.001 && slow > 0))
    throw Error('Choose a valid interval within this video.');
  const surface = canvas(width,height), g = surface.getContext('2d')!;
  if (p.filter && !('filter' in g))
    throw Error('This browser cannot apply video filters. Try a recent Chrome or export without a filter.');
  const {frames, audio: original, audioStart} = await inputTracks(media, signal, slow === 1 && !p.replaceAudio);
  const audio = p.replaceAudio ?? (original && cutSound(original,audioStart,start,end));
  const total = (end-start)*slow;
  let times = p.rate ? undefined : trimTimes(frames,start,end,slow);
  if (!p.rate && p.paintTimes?.length) times = withPaintTimes(times,p.paintTimes,total,slow);
  const scale = Math.max(width/media.width,height/media.height);
  const w=media.width*scale, h=media.height*scale;
  // An explicit rate describes the exported video. Slow motion changes the
  // source timestamp sampled for each frame, not that requested output rate.
  const fps = times ? Math.min(240,Math.max(1,times.length/total)) : p.rate ?? 30/slow;
  return withFrames(media,signal,frame => encodeFrames({
    canvas:surface, total, audio, times, fps, mp4:p.mp4, signal, progress,
    async draw(t) {
      const at=t/slow;
      const source=await frame(Math.min(end-.00001,start+at+.00001));
      g.save();
      g.filter=p.filter || 'none';
      g.drawImage(source,(width-w)*(p.position?.x ?? .5),(height-h)*(p.position?.y ?? .5),w,h);
      g.restore();
      p.paint?.(g,at);
    },
  }));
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
  const surface=canvas(width,height), g=surface.getContext('2d')!;
  return encodeFrames({
    ...options, canvas:surface, total:seconds, signal, progress,
    draw: time => paint(g,time/seconds),
  });
}
