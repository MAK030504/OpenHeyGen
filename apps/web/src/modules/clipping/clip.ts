import type { Media } from '../common/files.tsx';
import { convert } from '../common/convert.ts';
import { paintCaptions, type Cue } from './segments.ts';

export const lengths = ['15 seconds','30 seconds','1 minute','3 minutes','5 minutes'];
export const shapes = ['9:16 Vertical', '16:9 Wide', '1:1 Square'];
export const styles = ['None', 'Subtle Gray', 'Shadow Mint', 'Subtle Cyan', 'Stamp Red', 'Retro Gold'];

export interface Range { start: number; end: number }
export interface ClipDraft extends Range {
  media?: Media;
  position: number;
  length: string;
  shape: string;
  style: number;
  crop: number;
  notes: string;
  cues: Cue[];
  ranges: Range[];
  mp4: boolean;
}

export const defaults: ClipDraft = {
  position:0, length:lengths[2]!, shape:shapes[0]!, style:0, crop:50,
  notes:'', start:0, end:0, cues:[], ranges:[], mp4:false,
};
export const limit = (length: string) => [15,30,60,180,300][lengths.indexOf(length)] ?? 60;
export function frame(doc: ClipDraft) {
  const width = doc.shape === shapes[1] ? 1280 : 720;
  const height = doc.shape === shapes[0] ? 1280 : 720;
  const fraction = doc.crop / 100;
  const scale = doc.media ? doc.media.width/doc.media.height : width/height;
  const axis = scale > width/height ? 'horizontal' : scale < width/height ? 'vertical' : null;
  const position = {x:axis === 'horizontal' ? fraction : .5, y:axis === 'vertical' ? fraction : .5};
  return {width,height,axis,position};
}

export function issue(doc: ClipDraft, range: Range) {
  if (!doc.media) return 'Choose a video first.';
  if (!(range.start >= 0 && range.end > range.start && range.end <= doc.media.seconds + .001))
    return 'Choose a start and a later end within this video.';
  if (doc.style && !doc.cues.some(c=>c.text.trim() && c.start < range.end && c.end > range.start))
    return 'This part has no subtitles. Import timed captions, transcribe the video or select None.';
  return '';
}

export async function renderClips(doc: ClipDraft, ranges: Range[], signal: AbortSignal, tick: (progress:number)=>void) {
  for (const range of ranges) {
    const error = issue(doc,range);
    if (error) throw Error(error);
  }
  const files: Blob[] = [];
  const {width,height,position} = frame(doc);
  for (const {start,end} of ranges) {
    signal.throwIfAborted();
    files.push(await convert(doc.media!, {
      width,height,position,start,end,mp4:doc.mp4,paint:paintCaptions(doc.cues,doc.style,start),
    },signal,fraction=>tick((files.length+fraction)/ranges.length)));
  }
  return files;
}
