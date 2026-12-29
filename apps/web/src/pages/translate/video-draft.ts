import type { SpeechPart } from '../common/transcribe.ts';
import type { Media } from '../../modules/common/files.tsx';
import type { DubCue, DubOptions } from './dubbing.ts';
import type { CaptionLine } from '../platform/caption-track.ts';

export interface LanguageTrack {
  rows: DubCue[];
  options: DubOptions;
}
export interface TranslationDraft {
  media?: Media;
  position: number;
  transcript?: { words: SpeechPart[]; language: string };
  original: string;
  languages: string[];
  active: string;
  tracks: Map<string, LanguageTrack>;
}
export const track = (rows: DubCue[]): LanguageTrack => ({ rows, options: {} });
export const recording = (languages: string[], original: string, media?: Media, rows: DubCue[] = []): TranslationDraft =>
  ({ languages, original, media, position: 0, active: '', tracks: new Map([['', track(rows)]]) });

export function updateTrack(draft: TranslationDraft, key: string, changes: Partial<LanguageTrack>) {
  const tracks = new Map(draft.tracks);
  tracks.set(key, { ...(tracks.get(key) ?? track([])), ...changes });
  return { ...draft, active: key, tracks };
}

/** Keep speaker labels for editing, separate from what a voice should say. */
export function spokenCues(lines: CaptionLine[]): DubCue[] {
  return lines.map(({ text, start, end }) => {
    const label = /^(Speaker [0-9]+) · (.+)$/u.exec(text);
    return label ? { speaker: label[1], text: label[2]!, start, end } : { text, start, end };
  });
}

export function translatedCues(source: DubCue[], texts: string[]): DubCue[] {
  if (!Array.isArray(texts) || texts.length !== source.length || texts.some(t => typeof t !== 'string' || !t.trim()))
    throw Error('Some translated lines are missing. Try again or edit the words yourself.');
  return source.map(({ start, end, speaker, face, overlap }, i) => ({ start, end, speaker, face, overlap, text: texts[i]! }));
}
