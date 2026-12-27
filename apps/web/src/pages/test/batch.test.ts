import 'fake-indexeddb/auto';
import { ProviderError, type ProviderAdapter } from '@openheygen/contracts';
import { openStore, type BoundProvider } from '@openheygen/studio-core';
import { expect, test, vi } from 'vitest';
import { draftProject } from '../common/projects.ts';
import { loadQueue, runBatch, saveQueue, unfinished, type VideoStatus } from '../batch/run.ts';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
const adapter: ProviderAdapter = {
  manifest: { id: 'v', name: 'Voices', tagline: '', location: 'local', stages: ['voice', 'talking-photo'], credentials: [], dataSent: '', worksInBrowser: true },
  check: async () => ({ ok: true, message: '' }),
  voice: { maxChars: 1000, listVoices: async () => [], speak: async () => { throw new Error('unused'); }, estimate: () => ({ usd: 0, note: '' }) },
};
const bound: BoundProvider = { adapter, credentials: {} };
const face: BoundProvider = { adapter: { ...adapter, manifest: { ...adapter.manifest, location: 'browser' } }, credentials: {} };

async function setUp(name: string) {
  const store = await openStore(name);
  await store.avatars.put({ id: 'a', name: 'Ada', photoAssetId: 'p', consent: { basis: 'synthetic', attestedAt: 1 }, createdAt: 1 });
  const projects = ['One', 'Two'].map((title) => draftProject({ title, scripts: ['Hello.'], avatarId: 'a', voice: { providerId: 'v', voiceId: 'x', name: 'X', speed: 1, volume: 1 } }));
  for (const p of projects) await store.projects.put(p);
  return { store, projects };
}
const take = async () => ({ inputHash: 'h', segments: [], words: [], durationSec: 1, createdAt: 1, talkingPhotoProviderId: 'v' });
const render = async () => ({ blob: new Blob(['v']), mimeType: 'video/webm', durationSec: 1 });

test('makes one exported video for every project, and does not make it again', async () => {
  const { store, projects } = await setUp('batch-a'); const seen = new Map<string, VideoStatus>();
  const generate = vi.fn(take);
  await runBatch({ store, projects, voice: bound, face, resolution: '720p', signal: new AbortController().signal, onStatus: (id, s) => seen.set(id, s), generate, render });
  expect([...seen.values()].map((s) => s.kind)).toEqual(['done', 'done']);
  expect((await store.exports.list()).map((v) => v.title).sort()).toEqual(['One', 'Two']);
  expect((await store.projects.get(projects[0]!.id))!.scenes[0]!.take).not.toBeNull();
  expect(await unfinished(store, projects.map((p) => p.id))).toEqual([]);
});

test('one failure does not cost the others, but a refused key stops the batch', async () => {
  for (const [code, second] of [['rejected', 'done'], ['auth', 'stopped']] as const) {
    const { store, projects } = await setUp(`batch-${code}`); const seen = new Map<string, VideoStatus>(); let calls = 0;
    const generate = async () => { if (calls++ === 0) throw new ProviderError('v', code, 'No.'); return take(); };
    await runBatch({ store, projects, voice: bound, face, resolution: '720p', signal: new AbortController().signal, onStatus: (id, s) => seen.set(id, s), generate, render });
    expect([...seen.values()].map((s) => s.kind)).toEqual(['failed', second]);
  }
});

test('stopping makes nothing more, and the list survives a reload', async () => {
  const { store, projects } = await setUp('batch-stop'); const stop = new AbortController(); const seen = new Map<string, VideoStatus>();
  saveQueue(projects.map((p) => p.id));
  await runBatch({ store, projects, voice: bound, face, resolution: '720p', signal: stop.signal, onStatus: (id, s) => seen.set(id, s), generate: async () => { stop.abort(); return take(); }, render });
  expect([...seen.values()].map((s) => s.kind)).toEqual(['stopped', 'stopped']);
  expect((await unfinished(store, loadQueue())).map((p) => p.title)).toEqual(['One', 'Two']);
});
