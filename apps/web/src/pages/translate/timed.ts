import { subtitleText } from '@openheygen/studio-core';
import { captions, paintCaptions, type Cue } from '../../modules/clipping/segments.ts';
import { convert } from '../../modules/common/convert.ts';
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
/** Separate blocks keep simultaneous speakers at the same timestamp. */
export function subtitles(cues: readonly Cue[], vtt = false) {
  const ordered = [...cues].sort((a,b) => a.start - b.start);
  if (!ordered.some((cue,i) => i && ordered[i-1]!.end > cue.start)) return subtitleText(ordered,vtt);
  return (vtt ? 'WEBVTT\n\n' : '') + ordered.map((cue,i) => subtitleText([cue],vtt)
    .replace(/^(?:WEBVTT\n\n)?1\n/,(i+1)+'\n')).join('\n');
}

export type PaintText = (ctx:CanvasRenderingContext2D, time:number)=>void;
export function paintTranslation(cues:Cue[], captionsOn:boolean, paintText?:PaintText): PaintText {
  return (ctx,time) => {
    paintText?.(ctx,time);
    if (!captionsOn) return;
    const active = cues.filter(cue => cue.start <= time && cue.end > time);
    if (!active.length) return;
    const text = active.map(cue => cue.text).join(' • ');
    paintCaptions([{...active[0]!,text}],1,0)(ctx,time);
  };
}

export async function dub(media: Media, cues: Cue[], rendered: AudioBuffer, signal: AbortSignal,
  tick: (n: number) => void, captionsOn: boolean, paintText?:PaintText) {
  return convert(media, {
    width:media.width, height:media.height, replaceAudio:rendered,
    paint:paintTranslation(cues,captionsOn,paintText),
    paintTimes: captionsOn ? cues.flatMap(cue => [cue.start, cue.end]) : undefined,
  },signal,tick);
}
