/** How long a script takes to say, and how to cut it into parts a provider accepts. */
import { graphemes } from './text.ts';

const SENTENCE_END = /[.!?…。！？｡؟۔।॥]/u;
const FULL_WIDTH_END = /[。！？｡۔؟।॥]/u;
const CLAUSE_END = /[,;:，；：、､،؛—–]/u;
const CLOSERS = /["'”’»)\]」』）】]/u;

/** Seconds one character adds at normal speed. Rough averages, replaced by the real audio length after generation. */
function secondsFor(ch: string): number {
  if (/\s/u.test(ch)) return 0;
  if (SENTENCE_END.test(ch)) return 0.35;
  if (CLAUSE_END.test(ch)) return 0.18;
  if (/\p{N}/u.test(ch)) return 0.3;
  if (/\p{Script=Han}/u.test(ch)) return 0.23;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ch)) return 0.14;
  if (/\p{Script=Hangul}/u.test(ch)) return 0.19;
  if (/[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(ch)) return 0.1;
  return /\p{L}/u.test(ch) ? 0.078 : 0;
}
const rate = (speed: number) => (Number.isFinite(speed) && speed > 0 ? speed : 1);

export function estimateSpeechSeconds(text: string, speed = 1): number {
  let total = 0;
  for (const ch of text.trim()) total += secondsFor(ch);
  return total / rate(speed);
}

export interface ChunkLimits { maxChars: number; maxSeconds: number; speed?: number }

/**
 * Cuts a script so every part fits both limits. Prefers the end of a sentence, then a clause, then a word,
 * and cuts inside a word only when there is no other place. Nothing but whitespace at the cuts is dropped.
 */
export function chunkScript(text: string, { maxChars, maxSeconds, speed = 1 }: ChunkLimits): string[] {
  // A local glossary recording or IPA pronunciation must reach the voice in one piece.
  const chars = text.trim().split(/(⟦(?:rec[a-f\d]{32}|ipa[\p{L}ˈˌ]{1,80})⟧)/gu)
    .flatMap((part,index)=>index%2 ? [part] : graphemes(part));
  const chunks: string[] = [];
  let start = 0;
  while (start < chars.length) {
    let end = start; let length = 0; let seconds = 0;
    while (end < chars.length) {
      const ch = chars[end]!;
      length += ch.length; seconds += estimateSpeechSeconds(ch, speed);
      // Always take one character, or an impossible limit would loop forever.
      if (end > start && (length > maxChars || seconds > maxSeconds)) break;
      end++;
    }
    if (end < chars.length) end = bestCut(chars, start, end);
    const chunk = chars.slice(start, end).join('').trim();
    if (chunk) chunks.push(chunk);
    start = end;
    while (start < chars.length && /^\s+$/u.test(chars[start]!)) start++;
  }
  return chunks;
}

/** The best place to cut in (start, limit]. A cut very near the start is a last resort because it wastes a call. */
function bestCut(chars: string[], start: number, limit: number): number {
  const early = start + (limit - start) * 0.25;
  let sentence = 0; let clause = 0; let word = 0;
  for (let i = start + 1; i <= limit; i++) {
    const before = chars[i - 1]!; const after = chars[i] ?? ' ';
    if (/^\s/u.test(after) || /\s$/u.test(before)) word = i;
    if (CLOSERS.test(after) || SENTENCE_END.test(after)) continue;
    let p = i - 1;
    while (p > start && (CLOSERS.test(chars[p]!) || /^\s/u.test(chars[p]!))) p--;
    const mark = chars[p]!;
    // "3.5" and "1,000" are not places to stop: these marks count only when a space follows.
    const spaced = /^\s/u.test(after) || /\s$/u.test(before);
    if (/\n/.test(before) || FULL_WIDTH_END.test(mark) || (SENTENCE_END.test(mark) && spaced)) sentence = i;
    else if (/[，；：、､،؛—–]/u.test(mark) || (CLAUSE_END.test(mark) && spaced)) clause = i;
  }
  return [sentence, clause, word].find((i) => i > early) ?? ([word, clause, sentence].find((i) => i > start) ?? limit);
}
