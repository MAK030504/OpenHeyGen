// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { buildTimeline, isSilentScene, openStore } from '@openheygen/studio-core';
import { setUpBrowser } from '../../test/browser.ts';
import { editScript, scriptProject, type ScriptDraft } from './script-movie.ts';

test('script edits become timed Studio captions with a single shared background', async () => {
  setUpBrowser();
  const store = await openStore('script-video-test');
  const draft: ScriptDraft = { aspect: '9:16', text: 'First.\n\nSecond.', example: 1, time: 0, seconds: 5, style: 'Paper' };
  expect(scriptProject({ ...draft, text: '   ' })).toBeNull();
  const project = scriptProject(draft)!;
  expect(project.scenes.every(isSilentScene)).toBe(true);
  expect(buildTimeline(project)).toMatchObject({ duration: 10, sceneStarts: [0, 5] });
  expect(project.captions).toMatchObject({ enabled: true, styleId: 'paper' });
  await editScript(store, project, new Blob(['picture'], {type: 'image/png'}), 'event.png', new AbortController().signal);
  const [saved] = await store.projects.list();
  expect(saved?.scenes.map(s => s.script)).toEqual(['First.', 'Second.']);
  const images = await store.assets.list();
  expect(images).toHaveLength(1);
  for (const scene of saved!.scenes) expect(scene.background).toEqual({kind:'image', assetId:images[0]!.id});
});
