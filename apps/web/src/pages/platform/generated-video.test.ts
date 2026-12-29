// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { buildTimeline, openStore } from '@openheygen/studio-core';
import { decodeVideo, localVideo, type VideoRequest } from '../../lib/local-video.ts';
import { setUpBrowser } from '../../test/browser.ts';
import { openShot, saveShot } from '../creative/local-video-result.tsx';

const pair = { origin: 'http://127.0.0.1:8789', token: 'test-video' };
const first: VideoRequest = {
  prompt: '  A rolling marble. ', ratio: '9:16', seconds: 4, seed: 128,
  images: ['data:image/png;base64,iVBORw0KGgo='], referenceMode: 'first-frame',
};
const standard = {
  model: 'wan-t2v', name: 'Wan', ready: true, installed: true, reason: 'Ready', license: 'Apache-2.0',
  gb: 11.3, referenceMode: 'guide', supportsReference: true, supportsFirstFrame: true,
};

beforeEach(() => {
  setUpBrowser();
  for (const [key, value] of Object.entries({ videoWidth: 288, videoHeight: 512, readyState: 4, duration: 4.0625 })) {
    Object.defineProperty(HTMLVideoElement.prototype, key, { configurable: true, value });
  }
});
afterEach(() => vi.unstubAllGlobals());

test('a first-frame request never falls through to a loose reference after a model change', async () => {
  const send = vi.fn(async () => Response.json({ ...standard, supportsFirstFrame: false }));
  vi.stubGlobal('fetch', send);
  await expect(localVideo(pair, first, new AbortController().signal, vi.fn())).rejects.toThrow(/changed/);
  expect(send).toHaveBeenCalledTimes(1);
});

test('a stop during submission uses the returned job number and warns on an unconfirmed stop', async () => {
  const stopper = new AbortController();
  const posted: unknown[] = [];
  const warn = vi.fn();
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    posted.push(body);
    if (body.action === 'inspect') return Response.json(standard);
    if (body.action === 'submit') {
      stopper.abort();
      init.signal?.throwIfAborted();
      return Response.json({ id: 'personal-job' });
    }
    return Response.json({ error: 'Queue moved' }, { status: 409 });
  });
  await expect(localVideo(pair, first, stopper.signal, vi.fn(), warn)).rejects.toThrow();
  expect(posted).toEqual([
    { action: 'inspect', model: 'wan-t2v' },
    { ...first, prompt: first.prompt.trim(), action: 'submit', model: 'wan-t2v' },
    { action: 'cancel', model: 'wan-t2v', id: 'personal-job' },
  ]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('still be running'));
});

test('only decoded shots of the requested shape and duration are kept as full-length editable layers', async () => {
  const store = await openStore('wan-' + crypto.randomUUID());
  const signal = new AbortController().signal;
  const blob = new Blob(['fixture'], { type: 'video/mp4' });
  expect(() => decodeVideo('https://example.org/clip.mp4')).toThrow(/playable video/);
  await expect(saveShot(store, blob, 'Wrong shape', '16:9', 4, signal)).rejects.toThrow(/shape/);
  await expect(saveShot(store, blob, 'Wrong length', '9:16', 5, signal)).rejects.toThrow(/length/);
  expect(await store.assets.list()).toEqual([]);
  const asset = await saveShot(store, blob, first.prompt, '9:16', 4, signal);
  expect(asset).toMatchObject({ width: 288, height: 512, durationSec: 4.0625, name: 'A rolling marble.' });
  await openShot(store, asset, signal);
  const [project] = await store.projects.list();
  expect(buildTimeline(project!).duration).toEqual(asset.durationSec);
  expect(project?.scenes[0]?.elements[0]).toMatchObject({
    clipAssetId: asset.id, video: { inSec: 0, outSec: 4.0625, volume: 0 },
  });
  const reopened = await openStore('wan-audio-' + crypto.randomUUID());
  await reopened.assets.put(asset);
  await openShot(reopened, asset, signal, true);
  expect((await reopened.projects.list())[0]?.scenes[0]?.elements[0]).toMatchObject({ video: { volume: 1 } });
});
