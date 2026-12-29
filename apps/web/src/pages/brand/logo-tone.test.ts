import { expect, test } from 'vitest';
import { logoTone } from './logo-tone.ts';

const CLEAR = [0, 0, 0, 0]; const WHITE = [255, 255, 255, 255]; const BLACK = [17, 17, 17, 255]; const BLUE = [40, 120, 240, 255];
const picture = (...parts: Array<[pixel: number[], count: number]>) => parts.flatMap(([pixel, count]) => Array.from({ length: count }, () => pixel).flat());

test('a see-through logo is light or dark by the part that would vanish', () => {
  expect(logoTone(picture([CLEAR, 60], [WHITE, 40]))).toBe('light');
  expect(logoTone(picture([CLEAR, 60], [BLACK, 40]))).toBe('dark');
  expect(logoTone(picture([CLEAR, 60], [BLUE, 25], [WHITE, 15]))).toBe('light');
});

test('a logo that shows everywhere, or brings its own background, keeps the usual one', () => {
  expect(logoTone(picture([CLEAR, 60], [BLUE, 40]))).toBeUndefined();
  expect(logoTone(picture([WHITE, 70], [BLACK, 30]))).toBeUndefined();
  expect(logoTone(picture([CLEAR, 100]))).toBeUndefined();
});
