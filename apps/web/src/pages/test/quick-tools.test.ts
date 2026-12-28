// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, test, expect } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { setUpBrowser, sound } from '../../test/browser.ts';
import { path, dimensions, waveform, editSources, recordingFrom, type VideoOptions } from '../platform/quick-video.ts';
import { captionIssue } from '../platform/caption-tool.tsx';
import { publicScreen, screenPath } from '../platform/routes.ts';

beforeEach(setUpBrowser);

test('public tool routes have stable, directly addressable destinations', () => {
  for (const key of ['ai-captions', 'audio-to-video-converter', 'image-to-video', 'text-to-video']) {
    expect(screenPath(key)).toBe('#/tool/' + key);
    expect(publicScreen('tool', key)).toBe(key);
  }
  expect(publicScreen('tool', null)).toBe('tools');
  expect(publicScreen('tool', '__proto__')).toBeUndefined();
});

test('waveform reflects the maximum absolute sample in each equal-length interval', () => {
  expect(waveform(new Float32Array([0, -0.25, 0, 0, 0.5, 0.1]), 3)).toEqual([0.5, 0, 1]);
  expect(waveform(new Float32Array(3), 3)).toEqual([0, 0, 0]);
});

test('camera movements keep the image covering each output frame', () => {
  for (const aspect of ['16:9', '9:16', '1:1'] as const) {
    const { width, height } = dimensions(aspect);
    for (const motion of ['Still', 'Push in', 'Pull back', 'Pan right']) {
      for (const t of [0, 0.25, 0.5, 1]) {
        const [x, y, w, h] = path(width, height, 349, 960, motion, t);
        expect(x).toBeLessThanOrEqual(0.001);
        expect(y).toBeLessThanOrEqual(0.001);
        expect(x + w).toBeGreaterThanOrEqual(width - 0.001);
        expect(y + h).toBeGreaterThanOrEqual(height - 0.001);
      }
    }
  }
});
test('invalid recording data is rejected before it is saved', async () => {
  await expect(recordingFrom(new File(['invalid'], 'clip.mp3'))).rejects.toThrow(/Cannot read/);
});
test('Studio preserves confirmed narration and the editable title and background', async () => {
  const store = await openStore('studio-tools-data');
  const recording = await recordingFrom(new File([sound(2)], 'test.wav', { type: 'audio/wav' }));
  const picture = {
    width: 800,
    height: 800,
    seconds: 0,
    blob: new Blob(['test'], { type: 'image/png' }),
    video: false,
    name: 'image.png',
  };
  const options: VideoOptions = {
    motion: 'Still',
    title: 'Welcome',
    aspect: '9:16',
    seconds: 10,
    waveform: true,
    picture,
    recording,
    consent: null,
  };
  await expect(editSources(store, options, new AbortController().signal)).rejects.toThrow('permission');
  expect(await store.assets.list()).toEqual([]);
  const consent = { basis: 'synthetic', attestedAt: 123 } as const;
  await editSources(store, { ...options, consent }, new AbortController().signal);
  const project = (await store.projects.list())[0]!;
  const scene = project.scenes[0]!;
  expect(scene.background.kind).toBe('image');
  expect(scene.elements[0]).toMatchObject({ text: 'Welcome' });
  expect(project.aspect).toBe('9:16');
  expect(await store.assets.get(scene.audioAssetId!)).toMatchObject({ consent, name: 'test.wav' });
});
test('caption exports reject overlaps, missing text and out-of-range times', () => {
  const first = { start: 0, end: 2, text: 'Hello' };
  const next = { start: 2, end: 4, text: 'world' };
  expect(captionIssue([first, next], 4)).toBe('');
  for (const patch of [{ start: 1 }, { end: 4.1 }, { text: ' ' }, { end: NaN }, { start: 4 }])
    expect(captionIssue([first, { ...next, ...patch }], 4)).toContain('caption 2');
});
