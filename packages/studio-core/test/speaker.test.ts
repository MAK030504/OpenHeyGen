import { expect, test } from 'vitest';
import { poseAt } from '../src/speaker.ts';

function narration(amplitude: (second: number) => number, frequency = 220) {
  const rate = 24000;
  const audio = Float32Array.from({ length: rate * 4 }, (_, i) => amplitude(i / rate) * Math.sin(2 * Math.PI * frequency * i / rate));
  return {
    length: audio.length, sampleRate: rate, duration: 4, numberOfChannels: 2,
    getChannelData: (c: number) => c ? audio : audio.map(x => -x),
  } as AudioBuffer;
}

test('opposite stereo channels still drive the mouth and silence closes it', () => {
  const buffer = narration(t => t > 1 && t < 2 ? .25 : 0);
  expect(poseAt(buffer, .5, 'lively')).toBe(0);
  expect(poseAt(buffer, 1.5, 'lively')).toBe(2);
  expect(poseAt(buffer, 2.15, 'lively')).toBe(0);
  expect(poseAt(buffer, 1.5, 'lively')).toBe(2);
});

test('expression strength responds to quiet syllables relative to speech peaks', () => {
  const buffer = narration(t => t < 1 ? .13 : .25);
  expect(poseAt(buffer, .5, 'gentle')).toBe(1);
  expect(poseAt(buffer, .5, 'lively')).toBe(2);
});

test('noise floor and unavailable audio stay still, with blinking on the scene clock', () => {
  const buffer = narration(() => .002);
  expect(poseAt(buffer, 1, 'gentle')).toBe(0);
  expect(poseAt(buffer, 1, 'gentle', 2.6)).toBe(3);
  expect(poseAt(buffer, 4, 'lively')).toBe(0);
  expect(poseAt(buffer, -1, 'gentle')).toBe(0);
  expect(poseAt(undefined, 1, 'lively')).toBe(0);
  expect(poseAt(narration(() => .5), 1, undefined)).toBe(0);
});
