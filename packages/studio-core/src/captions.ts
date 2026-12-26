import type { CaptionTiming, Project, Scene, Word } from '@openheygen/contracts';
import type { CaptionStyle } from './api.ts';
import { estimateSpeechSeconds } from './speech.ts';
import { joinWords, tokenize } from './text.ts';

export const CAPTION_STYLES: CaptionStyle[] = [
  { id: 'plain', name: 'Plain', color: '#ffffff', highlight: '#ffffff', background: 'rgba(12, 20, 16, 0.72)', uppercase: false, weight: 600, outline: false },
  { id: 'marker', name: 'Marker', color: '#1b231f', highlight: '#a63a00', background: '#fff3c4', uppercase: false, weight: 600, outline: false },
  { id: 'poster', name: 'Poster', color: '#ffffff', highlight: '#ffd23f', background: null, uppercase: true, weight: 800, outline: true },
  { id: 'fern', name: 'Fern', color: '#eafff3', highlight: '#7ef0b2', background: '#123b28', uppercase: false, weight: 600, outline: false },
  { id: 'coral', name: 'Coral', color: '#ffffff', highlight: '#ff9d85', background: null, uppercase: false, weight: 800, outline: true },
  { id: 'paper', name: 'Paper', color: '#5c6761', highlight: '#101814', background: '#ffffff', uppercase: false, weight: 800, outline: false },
  { id: 'signal', name: 'Signal', color: '#ffffff', highlight: '#8fe9ff', background: '#17255a', uppercase: true, weight: 800, outline: false },
];
export function captionStyle(id: string): CaptionStyle { return CAPTION_STYLES.find((s) => s.id === id) ?? CAPTION_STYLES[0]!; }

/** Spreads words over a duration by how long each takes to say. Used when a provider returns no timing. */
export function estimateWords(text: string, durationSec: number, offset = 0): Word[] {
  const tokens = tokenize(text).map((t) => ({ text: t.text, weight: Math.max(0.08, estimateSpeechSeconds(t.text)) }));
  const total = tokens.reduce((sum, t) => sum + t.weight, 0);
  let at = 0;
  return tokens.map(({ text: word, weight }) => {
    const start = offset + (at / total) * durationSec; at += weight;
    return { text: word, start, end: offset + (at / total) * durationSec };
  });
}

/** Keeps provider timing in order and inside the audio, then moves it to its place in the scene. */
export function placeWords(words: readonly Word[], durationSec: number, offset = 0): Word[] {
  let last = 0;
  return words.filter((w) => w.text.trim() && Number.isFinite(w.start) && Number.isFinite(w.end)).map((w) => {
    const start = Math.min(durationSec, Math.max(last, w.start)); last = start;
    return { text: w.text.trim(), start: offset + start, end: offset + Math.min(durationSec, Math.max(start, w.end)) };
  });
}

/** Seconds a scene lasts: the real take, or an estimate from the script before it is generated. */
export function sceneDuration(scene: Scene): number {
  if (scene.take) return scene.take.durationSec;
  if (scene.audioAssetId && scene.captionTiming && validCaptionTiming(scene.captionTiming)) return scene.captionTiming.durationSec;
  return Math.max(2, estimateSpeechSeconds(scene.script, scene.voice?.speed));
}

/** Word timing from the start of the scene. A recording's captions follow the script as it is now, not as it was generated. */
export function sceneWords(scene: Scene): Word[] {
  const timed = timedCues(scene);
  if (timed) return timed.flatMap((cue) => cue.words);
  return defaultWords(scene);
}

function defaultWords(scene: Scene): Word[] {
  return scene.take?.words.length && !scene.audioAssetId ? scene.take.words : estimateWords(scene.script, sceneDuration(scene));
}

export interface Cue { words: Word[]; start: number; end: number; exact?: boolean }
export function buildCues(words: readonly Word[], maxChars = 42, maxSeconds = 5): Cue[] {
  const cues: Cue[] = [];
  let current: Word[] = [];
  const flush = () => { if (current.length) cues.push({ words: current, start: current[0]!.start, end: current.at(-1)!.end }); current = []; };
  for (const w of words) {
    const last = current.at(-1);
    if (last && (joinWords([...current, w].map((x) => x.text)).length > maxChars || w.end - current[0]!.start > maxSeconds
      || w.start - last.end > 0.7 || /[.!?…。！？؟۔।]["'”’»)」』）]*$/u.test(last.text))) flush();
    current.push(w);
  }
  flush();
  return cues;
}
/** Keep editable lines independent of aspect ratio, playback speed and export format. */
export function recordingCues(script: string, duration: number): Cue[] {
  return buildCues(estimateWords(script, duration), 30, Infinity);
}

export function cueText(cue: Cue): string {
  return joinWords(cue.words.map((word) => word.text));
}

export function validCaptionTiming(timing: CaptionTiming): boolean {
  const { durationSec, ranges } = timing;
  if (!Number.isFinite(durationSec) || durationSec <= 0 || !ranges.length) return false;
  let end = 0;
  for (const range of ranges) {
    if (!Number.isFinite(range.start) || !Number.isFinite(range.end) ||
        range.start < end || range.end <= range.start || range.end > durationSec) return false;
    end = range.end;
  }
  return true;
}

export function timedCues(scene: Scene): Cue[] | null {
  const timing = scene.captionTiming;
  if (!scene.audioAssetId || !timing || !validCaptionTiming(timing)) return null;
  const duration = scene.take?.durationSec ?? timing.durationSec;
  if (duration <= 0) return null;
  const lines = recordingCues(scene.script, timing.durationSec);
  if (lines.length !== timing.ranges.length) return null;
  const scale = duration / timing.durationSec;
  return lines.map((line, index) => {
    const range = timing.ranges[index]!;
    const start = range.start * scale; const end = Math.min(duration, range.end * scale);
    const span = line.end - line.start;
    const words = line.words.map((word) => ({
      text: word.text,
      start: word.start === line.start ? start : start + (word.start - line.start) / span * (end - start),
      end: word.end === line.end ? end : start + (word.end - line.start) / span * (end - start),
    }));
    return { start, end, words, exact: true };
  });
}

export function sceneCues(scene: Scene, maxChars: number, maxSeconds = 5): Cue[] {
  return timedCues(scene) ?? buildCues(defaultWords(scene), maxChars, maxSeconds);
}

/** Estimated captions linger briefly. An edited end is a hard stop, even in a short pause. */
export function cueAt(cues: readonly Cue[], time: number): Cue | undefined {
  const cue = cues.findLast((c) => c.start <= time);
  return cue && time < cue.end + (cue.exact ? 0 : 0.35) ? cue : undefined;
}

const stamp = (ms: number) => {
  const pad = (n: number, size = 2) => String(n).padStart(size, '0');
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};
/** Subtitles for the whole project. Scenes that are not generated yet use estimated timing. */
export function buildSrt(project: Project): string {
  const blocks: string[] = [];
  let offset = 0; let lastEnd = 0;
  for (const scene of project.scenes) {
    for (const cue of sceneCues(scene, 74, 6)) {
      const start = Math.max(lastEnd, Math.round((offset + cue.start) * 1000));
      lastEnd = Math.max(start + 1, Math.round((offset + cue.end) * 1000));
      const text = cueText(cue).replaceAll('-->', '→');
      blocks.push(`${blocks.length + 1}\n${stamp(start)} --> ${stamp(lastEnd)}\n${text}\n`);
    }
    offset += sceneDuration(scene);
  }
  return blocks.join('\n');
}
