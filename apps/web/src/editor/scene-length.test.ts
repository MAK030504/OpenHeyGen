import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { buildTimeline, createProject, isSilentScene, openStore, renderProblems, videoDefaults } from '@openheygen/studio-core';
import { isReady } from '../pages/common/projects.ts';
import { exportProject, importProject, parseProjectFile } from '../pages/projects/project-file.ts';
import { planScenes } from './generate.ts';
import { openProject } from './state.ts';

test('video layers set the first silent duration and keep an explicit cut through undo, reopening and a portable project', async () => {
  const store = await openStore('silent-layer');
  const p = createProject();
  const scene = p.scenes[0]!;
  await store.projects.put(p);
  const state = (await openProject(store, p.id))!;
  const poster = await store.addAsset({ kind: 'image', name: 'poster', blob: new Blob(['poster'], {type:'image/png'}) });
  const video = await store.addAsset({ kind: 'video', name: 'movie', blob: new Blob(['frames'], {type:'video/mp4'}) });
  state.addElements(scene.id, [{
    type: 'image', assetId: poster.id, clipAssetId: video.id, video: videoDefaults(5.8),
    id: 'clip', name: 'First clip', x: 0, y: 0, w: 1, h: 1, from: 0, to: 1,
  }]);
  const current = () => state.getSnapshot().project.scenes[0]!;
  expect(current().silentDurationSec).toBe(5.8);
  state.updateScene(scene.id, { silentDurationSec: 2.25 });
  state.undo();
  expect(current().silentDurationSec).toBe(5.8);
  state.redo();
  await state.saveNow();
  const saved = (await openProject(store, p.id))!.getSnapshot().project;
  expect(buildTimeline(saved).duration).toBe(2.25);
  expect(await isReady(saved)).toBe(true);
  const request = { project: saved, resolution: '720p' as const, assets: [], avatars: [], face: null, voiceFor: () => null };
  expect(await planScenes(request)).toMatchObject([{ state: 'ready', estimate: null }]);
  const raw = await (await exportProject(store, saved)).text();
  const loaded = await importProject(store, raw);
  expect(loaded.project.scenes[0]?.silentDurationSec).toBe(2.25);
  expect(await renderProblems(loaded.project, store)).toEqual([]);
  const broken = JSON.parse(raw);
  broken.project.scenes[0].silentDurationSec = -1;
  expect(() => parseProjectFile(JSON.stringify(broken))).toThrow(/damaged/);
  state.updateScene(scene.id, { audioAssetId: 'missing' });
  expect(isSilentScene(current())).toBe(false);
  expect(await planScenes({ ...request, project: state.getSnapshot().project, inventory: new Map() }))
    .toMatchObject([{ state: 'blocked', problems: [{code: 'missing-recording'}] }]);
});
