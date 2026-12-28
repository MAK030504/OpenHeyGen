import { it, expect } from 'vitest';
import { validateFaceEdit } from './face-edit.tsx';
import type { Media } from './files.tsx';

const media: Media = {
  name: 'test.mp4',
  video: true,
  width: 1280,
  height: 720,
  seconds: 8,
  blob: new Blob(['test'], { type: 'video/mp4' }),
};
const portrait = { ...media, video: false, blob: new Blob(['test'], { type: 'image/png' }) };
const person = { id: 'first', portrait, target: 'speaker' };
it('requires a grant per reference portrait', () => {
  expect(() => validateFaceEdit(media, { kind: 'recast', people: [person], prompt: '' })).toThrow(/permission/);
  expect(() =>
    validateFaceEdit(media, { kind: 'recast', people: [{ ...person, agreed: true }], prompt: '' }),
  ).not.toThrow();
});
it('rejects invalid clip durations and oversize requests before sending', () => {
  expect(() => validateFaceEdit({ ...media, seconds: 15 }, { kind: 'recast', people: [], prompt: '' })).toThrow(/3–10/);
  expect(() =>
    validateFaceEdit(
      { ...media, blob: new Blob([new Uint8Array(12 * 1024 * 1024)]) },
      { kind: 'lipsync', audio: new File(['test'], 'voice.wav') },
    ),
  ).toThrow(/smaller/);
});
