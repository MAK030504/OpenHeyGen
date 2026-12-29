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
export { subtitleText as subtitles } from '@openheygen/studio-core';
export async function dub(media: Media, cues: Cue[], rendered: AudioBuffer, signal: AbortSignal, tick: (n: number) => void, captionsOn: boolean) {
  return convert(media, {
    width:media.width, height:media.height, replaceAudio:rendered,
    paint:paintCaptions(cues,captionsOn ? 1 : 0,0),
    paintTimes: captionsOn ? cues.flatMap(cue => [cue.start, cue.end]) : undefined,
  },signal,n=>tick(.5+.5*n));
}
