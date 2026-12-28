import type { Voice } from '@openheygen/contracts';
import { speech } from './tags.ts';

export interface VoiceMatch {
  avatarId: string;
  description: string;
}

const filler = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'the', 'to', 'with', 'voice']);

/** Compare whole words, including accents and combining marks. A repeated word counts once. */
function words(value: string): string[] {
  return value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

export function preferences(description: string): string[] {
  return [...new Set(words(description).filter((word) => !filler.has(word)))];
}

function details(voice: Voice): Set<string> {
  const { language, accent } = speech(voice);
  const values = [voice.description, voice.gender, voice.language, language, accent];
  return new Set(words(values.join(' ')));
}

/** A voice name or a portrait tells us nothing about how the voice sounds. */
export function rankVoices(voices: Voice[], description: string) {
  const wanted = preferences(description);
  const matches = voices.flatMap((voice) => {
    const available = details(voice);
    const terms = wanted.filter((word) => available.has(word));
    return terms.length ? [{ voice, terms }] : [];
  });
  // Stable sorting keeps the source's order for equally good matches.
  return matches.sort((a, b) => b.terms.length - a.terms.length);
}
