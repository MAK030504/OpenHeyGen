import { expect, test } from 'vitest';
import { preferences, rankVoices } from './match.ts';

test('ranks by distinct matching words, preserving the order of ties and leaving the source list intact', () => {
  const voices = [
    { id: 'a', name: 'A', description: 'Warm warm warm' },
    { id: 'b', name: 'B', description: 'Calm' },
    { id: 'c', name: 'C', description: 'Calm, warm' },
  ];
  expect(rankVoices(voices, 'A CALM and warm voice, warm!')).toEqual([
    { voice: voices[2], terms: ['calm', 'warm'] },
    { voice: voices[0], terms: ['warm'] },
    { voice: voices[1], terms: ['calm'] },
  ]);
  expect(voices.map((v) => v.id)).toEqual(['a', 'b', 'c']);
});

test('matches language names, accents, type and descriptions without guessing from a name', () => {
  const voice = { id: 'a', name: 'Sam', language: 'pt-BR', gender: 'neutral' };
  expect(rankVoices([voice], 'Portuguese Brazil neutral')[0]?.terms).toEqual(['portuguese', 'brazil', 'neutral']);
  expect(rankVoices([{ id: 'b', name: 'Warm' }, { id: 'c', name: 'C', description: 'warmth' }], 'warm')).toEqual([]);
});

test('normalizes equivalent spellings and keeps combining marks in words', () => {
  const voice = { id: 'a', name: 'A', description: 'Café, हिन्दी' };
  expect(rankVoices([voice], 'CAFE\u0301 हिन्दी')[0]?.terms).toEqual(['café', 'हिन्दी']);
});

test('empty descriptions and filler alone give no suggestions', () => {
  expect(preferences(' A voice with the ... ')).toEqual([]);
  expect(rankVoices([{ id: 'a', name: 'A', description: 'Voice for the stage' }], 'a voice')).toEqual([]);
});
