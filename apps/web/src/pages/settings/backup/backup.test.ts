import 'fake-indexeddb/auto';
import { createProject, openStore } from '@openheygen/studio-core';
import { beforeEach, expect, test, vi } from 'vitest';
import { folderStore } from '../../projects/folders.ts';
import { createBackup } from './create.ts';
import { pack } from './format.ts';
import { restoreBackup } from './restore.ts';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } });
});

async function filled(name: string) {
  const store = await openStore(name);
  const photo = await store.addAsset({ kind: 'image', name: 'me.png', blob: new Blob(['photo-bytes'], { type: 'image/png' }) });
  await store.avatars.put({ id: 'a1', name: 'Me', photoAssetId: photo.id, consent: { basis: 'self', attestedAt: 5 }, createdAt: 1 });
  await store.brandKits.put({ id: 'k1', name: 'Kit', colors: ['#112233'], logoAssetId: null, createdAt: 1, fonts: { Title: { id: 'f', name: 'Face', file: new Blob(['font']) } } });
  const project = { ...createProject('16:9', 'Launch'), brandKitId: 'k1', folderId: 'd1' };
  project.scenes[0]!.avatarId = 'a1';
  await store.projects.put(project);
  await store.storyboards.put({ id: 's1', title: 'Plan', createdAt: 1, content: { scenes: [] } });
  folderStore.set([{ id: 'd1', name: 'Work', parentId: null, createdAt: 1 }]);
  return { store, photo, project };
}

test('a backup restores into an empty browser', async () => {
  const { store, photo, project } = await filled('from');
  const file = await createBackup(store);
  folderStore.set([]);
  const target = await openStore('to');
  const result = await restoreBackup(target, file);
  expect(result.skipped).toBe(0);
  expect(await (await target.assets.get(photo.id))!.blob.text()).toBe('photo-bytes');
  const restored = (await target.projects.get(project.id))!;
  expect([restored.title, restored.brandKitId, restored.folderId, restored.scenes[0]!.avatarId]).toEqual(['Launch', 'k1', 'd1', 'a1']);
  expect(await (await target.brandKits.get('k1'))!.fonts!.Title!.file!.text()).toBe('font');
  expect(await target.storyboards.get('s1')).toBeDefined();
  expect(folderStore.get().map((f) => f.name)).toEqual(['Work']);
});

test('permission is not taken from a backup file', async () => {
  const { store } = await filled('consent-from');
  const target = await openStore('consent-to');
  await restoreBackup(target, await createBackup(store));
  expect((await target.avatars.get('a1'))!.consent.attestedAt).toBe(0);
});

test('restoring never replaces what is already here', async () => {
  const { store, project } = await filled('twice');
  const file = await createBackup(store);
  await store.projects.put({ ...project, title: 'Edited since' });
  const result = await restoreBackup(store, file);
  expect(result.added).toBe(0);
  expect((await store.projects.get(project.id))!.title).toBe('Edited since');
});

test('a wrong or cut-off file changes nothing', async () => {
  const { store } = await filled('damaged-from');
  const file = await createBackup(store);
  const target = await openStore('damaged-to');
  await expect(restoreBackup(target, new Blob(['hello']))).rejects.toThrow('not a backup');
  await expect(restoreBackup(target, file.slice(0, file.size - 3))).rejects.toThrow('damaged');
  expect(await target.assets.list()).toEqual([]);
});

test('a picture type that can carry scripts is left out', async () => {
  const manifest = { format: 'openheygen-backup', version: 1, assets: [{ id: 'x', kind: 'image', name: 'x.svg', size: 3, type: 'image/svg+xml', createdAt: 1 }] };
  const target = await openStore('svg');
  const result = await restoreBackup(target, pack(manifest, [new Blob(['<a>'])]));
  expect(result.skipped).toBe(1);
  expect(await target.assets.list()).toEqual([]);
});
