import type { Project, Scene, Word } from '@openheygen/contracts';
import type { CaptionStyle } from './api.ts';
import { estimateSpeechSeconds } from './speech.ts';
import { isSilentScene } from './project.ts';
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
  if (isSilentScene(scene)) return scene.silentDurationSec;
  return scene.take ? scene.take.durationSec : Math.max(2, estimateSpeechSeconds(scene.script, scene.voice?.speed));
}

/** Word timing from the start of the scene. A recording's captions follow the script as it is now, not as it was generated. */
export function sceneWords(scene: Scene): Word[] {
  return scene.take?.words.length && !scene.audioAssetId ? scene.take.words : estimateWords(scene.script, sceneDuration(scene));
}

export interface Cue { words: Word[]; start: number; end: number }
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
/** The caption on screen now. It stays for a moment after the last word so short pauses do not flicker. */
export function cueAt(cues: readonly Cue[], time: number): Cue | undefined {
  const cue = cues.findLast((c) => c.start <= time);
  return cue && time < cue.end + 0.35 ? cue : undefined;
}

const stamp = (ms: number) => {
  const pad = (n: number, size = 2) => String(n).padStart(size, '0');
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};
/** One formatter for project exports and standalone subtitle tools. */
export function subtitleText(cues: readonly { text:string; start:number; end:number }[], vtt=false): string {
  if (!cues.length) return '';
  const time = (ms:number) => vtt ? stamp(ms).replace(',', '.') : stamp(ms);
  let lastEnd=0;
  const blocks = cues.map((cue,i)=>{
    const start=Math.max(lastEnd,Math.round(cue.start*1000));
    lastEnd=Math.max(start+1,Math.round(cue.end*1000));
    const line=cue.text.trim().replace(/\s*[\r\n]+\s*/g, ' ');
    const text=vtt ? line.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') : line.replaceAll('-->', '→');
    return `${i+1}\n${time(start)} --> ${time(lastEnd)}\n${text}\n`;
  });
  return (vtt ? 'WEBVTT\n\n' : '') + blocks.join('\n');
}
/** Scenes without a generated take use the same estimated clock as the preview. */
export function buildSrt(project: Project, vtt = false): string {
  const cues: Word[] = [];
  let offset = 0;
  for (const scene of project.scenes) {
    for (const cue of buildCues(sceneWords(scene), 74, 6)) {
      cues.push({ start:offset+cue.start, end:offset+cue.end, text:joinWords(cue.words.map(w=>w.text)) });
    }
    offset += sceneDuration(scene);
  }
  return subtitleText(cues,vtt);
}
