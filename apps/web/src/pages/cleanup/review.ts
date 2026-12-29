import Fuse from 'fuse.js';
import type { Cue } from '../../modules/clipping/segments.ts';
import { fillers, type Cut } from './speech.ts';

const overlaps = (a: Cut | Cue, b: Cut | Cue) => a.start < b.end && b.start < a.end;

/** Compare adjacent takes using Fuse. Only propose whole, independently timed cues.
 * Leave short repetitions, overlapping dialogue and the final take untouched. */
export function speechReview(input: Cue[], seconds: number) {
  const rows = input.filter(c => c.start >= 0 && c.end > c.start && c.end <= seconds + .01)
    .map(c => ({ ...c, end: Math.min(c.end, seconds) }))
    .sort((a, b) => a.start - b.start);
  const isolated = rows.map((a, i) => !rows.some((b, j) => i !== j && overlaps(a, b)));
  const fill = fillers(rows.filter((_, i) => isolated[i]), seconds);
  const repeats: Cut[] = [];
  const tokens = rows.map(c => c.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  for (let i = 0; i < rows.length; i++) {
    const first = rows[i]!;
    const phrase: string[] = [];
    for (let j = i + 1; j < rows.length; j++) {
      const last = rows[j - 1]!, again = rows[j]!;
      if (!isolated[j - 1] || again.start - first.start > 12) break;
      phrase.push(...tokens[j - 1]!);
      if (phrase.length > 30) break;
      if (phrase.length < 3 || again.start - last.end > 3 || tokens[j]![0] !== phrase[0]) continue;
      const next: string[] = [];
      for (let k = j; k < rows.length && next.length < phrase.length && isolated[k]; k++) {
        if (rows[k]!.start - again.start > 12) break;
        next.push(...tokens[k]!);
      }
      if (next.length < phrase.length) continue;
      const matches = new Fuse([next.slice(0,phrase.length).join(' ')], { threshold: .08, distance: 0 });
      if (!matches.search(phrase.join(' ')).length) continue;
      repeats.push({start:first.start, end:last.end, label:'Earlier take “' + phrase.join(' ').slice(0,64) + '”'});
      i = j - 1;
      break;
    }
  }
  return {rows, fill, repeats};
}

export function safePauses(cuts: Cut[], speech: Cue[]) {
  return cuts.filter(cut => !speech.some(word => overlaps(cut, word)));
}
