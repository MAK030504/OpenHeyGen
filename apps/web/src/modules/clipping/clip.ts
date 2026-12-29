import type { Media } from '../common/files.tsx';
import { exportShot } from './export.ts';
import { shotTimeline, type Shot } from './takes.ts';

const durations = [
  ['Auto (0–3 min)',0,180], ['Under 30s',0,29], ['30s – 60s',30,60], ['1 – 3 min',60,180], ['3+ min',180,300],
  ['15 seconds',15,15], ['30 seconds',30,30], ['1 minute',60,60], ['3 minutes',180,180], ['5 minutes',300,300],
] as const;
export const lengths = durations.map(row=>row[0]);
export const shapes = ['9:16 Vertical', '16:9 Wide', '1:1 Square'];
export const styles = ['None', 'Subtle Gray', 'Shadow Mint', 'Subtle Cyan', 'Stamp Red', 'Retro Gold'];
export const limit = (length: string) => durations.find(row=>row[0]===length)?.[2] ?? 60;
export const minimum = (length: string) => durations.find(row=>row[0]===length)?.[1] ?? 0;

export function frame(doc: {shape:string;crop:number;media?:Media}) {
  const width = doc.shape === shapes[1] ? 1280 : 720;
  const height = doc.shape === shapes[0] ? 1280 : 720;
  const fraction = doc.crop / 100;
  const scale = doc.media ? doc.media.width/doc.media.height : width/height;
  const axis = scale > width/height ? 'horizontal' : scale < width/height ? 'vertical' : null;
  const position = {x:axis === 'horizontal' ? fraction : .5, y:axis === 'vertical' ? fraction : .5};
  return {width,height,axis,position};
}

export function issue(media:Media, shot:Shot) {
  const {start,end,words,removed,style} = shot;
  if (!(start >= 0 && end > start && end <= media.seconds + .001))
    return 'Choose a start and a later end within this video.';
  if (style && !words.some((c,i)=>!removed.has(i) && c.text.trim() && c.start < end && c.end > start))
    return 'This part has no subtitles. Import timed captions, transcribe the video or select None.';
  if (style && words.some((c,i)=>!removed.has(i) && !c.text.trim() && c.start<end && c.end>start))
    return 'A caption in this clip is empty. Enter text, cut the line or select None.';
  return '';
}

/** Validate the entire queue before encoding or adding the first clip to the library. */
export async function renderClips(media:Media, shots:Shot[], signal:AbortSignal,
  tick:(progress:number,index:number)=>void, save?:(file:Blob,shot:Shot,index:number)=>Promise<void>) {
  for (const shot of shots) {
    signal.throwIfAborted();
    const error = issue(media,shot);
    if (error) throw Error(error);
    shotTimeline(shot,media.seconds);
  }
  const files:Blob[]=[];
  for (const [i,shot] of shots.entries()) {
    signal.throwIfAborted();
    tick(i/shots.length,i);
    const file = await exportShot(media,shot,signal,f=>tick((i+f)/shots.length,i));
    signal.throwIfAborted();
    if (save) await save(file,shot,i);
    else files.push(file);
  }
  return files;
}
