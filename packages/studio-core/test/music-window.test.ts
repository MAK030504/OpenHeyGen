import { expect, test } from 'vitest';
import { musicWindow } from '../src/music-window.ts';

const track = { assetId: 'sound', name: 'Sound', volume: .3 };
test('older scores loop and seek on their original timeline', () => {
  expect(musicWindow(track, 2, 3, 8)).toEqual({ delay: 0, length: 5, offset: 1, loop: true });
});
test('an effect waits until its cue and plays once, even when seeking', () => {
  const cue = { ...track, startSec: 2.5, loop: false };
  expect(musicWindow(cue, 2, 1, 8)).toEqual({ delay: 1.5, length: 2, offset: 0, loop: false });
  expect(musicWindow(cue, 2, 3, 8)).toEqual({ delay: 0, length: 1.5, offset: .5, loop: false });
  expect(musicWindow(cue, 2, 4.5, 8)).toBeNull();
  expect(musicWindow(cue, 2, 1, 2)).toBeNull();
  expect(musicWindow(cue, 2, 1, 3)?.length).toBe(.5);
});
