import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { createProject, openStore } from '@openheygen/studio-core';
import { exportProject, importProject, parseProjectFile } from '../projects/project-file.ts';

test('project backups preserve sound start and repeat settings but cannot assert usage rights', async () => {
  const store = await openStore('score-backup');
  const p = createProject();
  const music = await store.addAsset({ kind:'audio', blob:new Blob(['test'],{type:'audio/wav'}), name:'Cue',
    sound:{ kind:'effect', rights:'Original' } });
  p.music = { assetId:music.id, name:'Cue', startSec:.45, loop:false, volume:.65 };
  const raw = await (await exportProject(store,p)).text();
  const loaded = await importProject(store,raw);
  expect(loaded.project.music).toMatchObject({startSec:.45,loop:false,volume:.65});
  expect((await store.assets.get(loaded.project.music!.assetId))?.sound).toBeUndefined();
  for (const broken of [{startSec:-1},{loop:'true'}]) {
    const file = JSON.parse(raw);
    Object.assign(file.project.music,broken);
    expect(()=>parseProjectFile(JSON.stringify(file))).toThrow(/damaged/);
  }
});
