import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { createProject, openStore, videoDefaults } from '@openheygen/studio-core';
import { exportProject, importProject, parseProjectFile } from '../projects/project-file.ts';

test('project backups preserve source trims, volume and typefaces and validate the range',async()=>{
  const store = await openStore('media-backup');
  const p = createProject();
  const pic = await store.addAsset({kind:'image',blob:new Blob(['image'],{type:'image/png'}),name:'poster'});
  const clip = await store.addAsset({kind:'video',blob:new Blob(['video'],{type:'video/webm'}),name:'fruit'});
  const base = {x:0,y:0,w:1,h:1,from:0,to:1,name:'Title'};
  const video = {...videoDefaults(4)!, inSec:1.2,outSec:2.5,loop:true,fit:'fill' as const,volume:.5};
  p.scenes[0]!.elements = [
    {...base,id:'first',type:'image',assetId:pic.id,clipAssetId:clip.id,video},
    {...base,id:'second',type:'text',font:'Serif',text:'Fruit',color:'#123456',weight:400,size:30,align:'left'},
  ];
  const raw=await (await exportProject(store,p)).text();
  const loaded=await importProject(store,raw);
  expect(loaded.project.scenes[0]!.elements).toMatchObject([{video},{font:'Serif'}]);
  for (const broken of [{outSec:4.1},{inSec:2.5},{inSec:-1},{fit:'wide'},{volume:3},{loop:'yes'}]) {
    const file=JSON.parse(raw);
    Object.assign(file.project.scenes[0].elements[0].video,broken);
    expect(()=>parseProjectFile(JSON.stringify(file))).toThrow(/damaged/);
  }
});

test('a transition comes back from a project file, and a damaged one is refused',async()=>{
  const store=await openStore('transition-backup');
  const p=createProject();
  p.scenes[0]!.transition={kind:'wipe',ms:900};
  const raw=await (await exportProject(store,p)).text();
  expect((await importProject(store,raw)).project.scenes[0]!.transition).toEqual({kind:'wipe',ms:900});
  for (const transition of [{kind:'spin',ms:900},{kind:'fade',ms:0},{kind:'fade',ms:9000},{kind:'fade'},'fade',null]) {
    const file=JSON.parse(raw); file.project.scenes[0].transition=transition;
    expect(()=>parseProjectFile(JSON.stringify(file)),JSON.stringify(transition)).toThrow(/damaged/);
  }
});
