import 'fake-indexeddb/auto';
import { unzipSync, strFromU8 } from 'fflate';
import { draftArchive } from './authoring.ts';
import { expect, it } from 'vitest';
import { createProject, createScene, openStore, sceneInputHash } from '@openheygen/studio-core';
import { priorTakes, revisePanels } from './revision.ts';

it('reorders existing picture panels and assigns new IDs for changed or repeated lines',()=>{
  const old = [{id:'A',text:'One.',picture:new Blob(['one'])},{id:'B',text:'Two.'}];
  const result = revisePanels(old,['Two.','One.','One.','Three.']);
  expect(result[0]).toBe(old[1]);
  expect(result[1]).toBe(old[0]);
  expect(result[2]?.picture).toBeUndefined();
  expect(new Set(result.map(x=>x.id)).size).toBe(4);
});

it('matches consented Studio speech by panel identity and fingerprint, excluding missing takes',async()=>{
  const store = await openStore('agent-revision');
  await store.avatars.put({id:'speaker',name:'Speaker',createdAt:1,photoAssetId:'portrait',consent:{basis:'self',attestedAt:1}});
  const sound = await store.addAsset({name:'Voice',kind:'audio',blob:new Blob(['audio'])});
  const voice = {name:'Narrator',voiceId:'voice',providerId:'speaker',speed:1,volume:1};
  const scene = {...createScene(),script:'A new day.',voice,avatarId:'speaker'};
  const project = createProject();
  const take = {inputHash:await sceneInputHash(scene,'720p','still'),durationSec:1,words:[],createdAt:10,
    segments:[{audioAssetId:sound.id,videoAssetId:null,durationSec:1}],talkingPhotoProviderId:'still'};
  project.scenes = [{...scene,take}];
  await store.projects.put(project);
  const signal = new AbortController().signal;
  const read = (text=scene.script, avatar:string|null='speaker', speed=1) =>
    priorTakes(store,[{id:scene.id,text}],avatar,{...voice,speed},signal);
  expect((await read()).get(scene.id)).toEqual(take);
  expect((await read('Another day.')).size).toBe(0);
  expect((await read(scene.script,null)).size).toBe(0);
  expect((await read(scene.script,'speaker',1.1)).size).toBe(0);
  await store.assets.remove(sound.id);
  expect((await read()).size).toBe(0);
  await store.avatars.remove('speaker');
  await expect(read()).rejects.toThrow(/permission/);
});

it('keeps edited narration, settings and deduplicated attachments in the download',async()=>{
  const photo=new Blob(['photo'],{type:'image/png'});
  const signal=new AbortController().signal;
  const archive=await draftArchive({rows:[{text:'Hello',picture:photo}],files:[{picture:photo}],aspect:'1:1'},'Hello',signal);
  const files=unzipSync(new Uint8Array(await archive.arrayBuffer()));
  expect(Object.keys(files)).toEqual(['draft.json','script.txt','media/1.png']);
  expect(JSON.parse(strFromU8(files['draft.json']!))).toMatchObject({aspect:'1:1',rows:[{picture:{file:'media/1.png'}}]});
  expect(strFromU8(files['script.txt']!)).toBe('Hello');
  expect(strFromU8(files['media/1.png']!)).toBe('photo');
});
