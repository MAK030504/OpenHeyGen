// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, test, expect } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { setUpBrowser, sound } from '../../test/browser.ts';
import { path, dimensions, waveform, editSources, recordingFrom, type VideoOptions } from '../platform/quick-video.ts';
import { saveIllustration, speakerFrames, illustration } from '../avatars/illustration.ts';
import { exportProject, importProject } from '../projects/project-file.ts';
import { saveLook } from '../avatars/appearance.ts';
import { captionIssue } from '../platform/caption-tool.tsx';
import { publicScreen, screenPath } from '../platform/routes.ts';

beforeEach(setUpBrowser);

test('public tool routes have stable, directly addressable destinations', () => {
  for (const key of ['talking-avatar', 'ai-captions', 'audio-to-video-converter', 'image-to-video', 'text-to-video']) {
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

test('animated illustration survives a project file round trip, with fresh permissions in a new profile', async () => {
  const store = await openStore('illustration-export');
  const voice = await recordingFrom(new File([sound(2)], 'test.wav', { type: 'audio/wav' }));
  const frames = await speakerFrames('Sky');
  const v: VideoOptions = {
    motion: 'Still', title: 'Hello', aspect: '1:1', seconds: 2, waveform: false,
    speaker: { name: 'Sky', frames, motion: 'gentle' }, consent: { basis: 'self', attestedAt: 42 },
  };
  await expect(editSources(store, v, new AbortController().signal)).rejects.toThrow('recording');
  await editSources(store, { ...v, recording: voice }, new AbortController().signal);
  const saved = (await store.projects.list())[0]!;
  const copy = await openStore('illustration-restore');
  const { project, unconfirmed } = await importProject(copy, await (await exportProject(store, saved)).text());
  expect(project.scenes[0]?.layout).toMatchObject({ mode: 'circle', speechMotion: 'gentle' });
  expect(project.scenes[0]?.avatarId).toEqual(unconfirmed[0]!.id);
  expect(illustration(unconfirmed[0]!)).toBe('Sky');
  expect(unconfirmed[0]?.consent.attestedAt).toBe(0);
});
test('withdrawn illustrations cannot be silently re-added or substituted', async () => {
  const store = await openStore('speaker-revoke');
  const signal = new AbortController().signal;
  const id = await saveIllustration(store, 'Sage', signal);
  const avatar = (await store.avatars.get(id))!;
  await store.avatars.put({ ...avatar, consent: { ...avatar.consent, attestedAt: 0 } });
  await expect(saveIllustration(store, 'Sage', signal)).rejects.toThrow('permission');
  expect(await store.avatars.list()).toHaveLength(1);
  await expect(speakerFrames('Unknown')).rejects.toThrow('illustrated');
});
test('edited looks retain their own image instead of regenerating the original illustration', async () => {
  const store = await openStore('illustration-look');
  const avatar = (await store.avatars.get(await saveIllustration(store, 'Sage', new AbortController().signal)))!;
  const changed = await saveLook(store, avatar, 'New version', new Blob(['new']));
  expect(illustration(changed)).toBeUndefined();
  expect(illustration(avatar)).toBe('Sage');
});
