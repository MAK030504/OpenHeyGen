import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { buildSrt, buildTimeline, createProject, createScene, estimateScene, generateScene, isSilentScene, isTakeCurrent, openStore, renderProblems, sceneDuration, sceneProblems } from '../src/index.ts';
import { fakeDecode, fakeFace, fakeVoice, seed } from './helpers.ts';

test('two unvoiced scenes keep the chosen cuts and caption times without a presenter or generated media', async () => {
  const store = await openStore('visual-scenes');
  const first = { ...createScene(), script: 'One', silentDurationSec: 3.25 };
  const second = { ...createScene(), script: 'Two', silentDurationSec: 2.5 };
  const project = { ...createProject(), scenes: [first, second] };
  expect(sceneProblems(first, [])).toEqual([]);
  expect(buildTimeline(project)).toMatchObject({ duration: 5.75, sceneStarts: [0, 3.25] });
  expect(buildSrt(project)).toContain('00:00:03,250 --> 00:00:05,750');
  expect(await renderProblems(project, store)).toEqual([]);
  const avatar = await seed(store, { silentDurationSec: 1, voice: null });
  expect(await renderProblems({ ...project, scenes: [avatar] }, store)).toEqual([]);
  await store.avatars.remove('av');
  expect(await renderProblems({ ...project, scenes: [avatar] }, store)).toEqual([expect.stringMatching(/deleted/)]);
  for (const invalid of [NaN, Infinity, 0, .01, 3601]) {
    expect(isSilentScene({ ...first, silentDurationSec: invalid })).toBe(false);
  }
});

test('no presenter means no face request, no face fee and no face dependency on a voiceover', async () => {
  const store = await openStore('voiceover');
  const voice = fakeVoice();
  const face = fakeFace();
  face.bound.adapter.prepare = async () => { throw Error('Unexpected presenter request'); };
  const scene = await seed(store, { avatarId: null, silentDurationSec: 1 });
  expect(isSilentScene(scene)).toBe(false);
  expect(estimateScene(scene, voice.bound, face.bound, '720p').usd).toBeCloseTo(scene.script.length / 1000);
  const take = await generateScene({
    scene, store, resolution: '720p', voice: voice.bound, talkingPhoto: face.bound,
    decodeAudio: fakeDecode, signal: new AbortController().signal,
  });
  expect(sceneDuration({ ...scene, take })).toBe(6);
  expect(take.talkingPhotoProviderId).toBeNull();
  expect(take.segments[0]!.videoAssetId).toBeNull();
  expect(await isTakeCurrent({ ...scene, take })).toBe(true);
  expect(await isTakeCurrent({ ...scene, take, avatarId: 'av' })).toBe(false);
  expect(await isTakeCurrent({ ...scene, take, voice: { ...scene.voice!, pitch: -1 } })).toBe(false);
  expect(await isTakeCurrent({ ...scene, take, voice: { ...scene.voice!, pauseSec: .25 } })).toBe(false);
  expect(await isTakeCurrent({ ...scene, take: { ...take, segments: [{ ...take.segments[0]!, videoAssetId: 'not-a-voiceover' }] } })).toBe(false);
  expect(voice.calls).toHaveLength(1);
  expect(face.calls).toHaveLength(0);
});

test('recordings still require permission without a presenter', async () => {
  const store = await openStore('recording-only');
  const audio = await store.addAsset({ kind: 'audio', name: 'clip', blob: new Blob(['sec=2.25']) });
  const scene = { ...createScene(), audioAssetId: audio.id };
  const run = () => generateScene({
    scene, store, resolution: '480p', voice: null, talkingPhoto: fakeFace().bound,
    decodeAudio: fakeDecode, signal: new AbortController().signal,
  });
  await expect(run()).rejects.toThrow(/whose voice/);
  await store.assets.put({ ...audio, consent: { basis: 'self', attestedAt: 1 } });
  const take = await run();
  expect(take.segments).toEqual([{ durationSec: 2.25, audioAssetId: audio.id, videoAssetId: null }]);
  expect(await renderProblems({ ...createProject(), scenes: [{ ...scene, take }] }, store)).toEqual([]);
  await store.assets.remove(audio.id);
  expect(await renderProblems({ ...createProject(), scenes: [{ ...scene, take }] }, store)).toEqual([expect.stringMatching(/missing/)]);
  await store.assets.put(audio);
  expect(await renderProblems({ ...createProject(), scenes: [{ ...scene, take }] }, store)).toEqual([expect.stringMatching(/whose voice/)]);
});
