import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { createProject, openStore } from '@openheygen/studio-core';
import { storeVideo } from '../videos/file.ts';

const result={mimeType:'video/webm',durationSec:3,blob:new Blob(['sample'],{type:'video/webm'})};

test('each video has its own caption files even when the draft and earlier exports change',async()=>{
  const store=await openStore('video-versions');
  const p=createProject();
  p.captions.enabled=false;
  const s=p.scenes[0]!;
  s.script='The original words.';
  const a=await storeVideo(store,p,result);
  s.script='A later script.';
  const b=await storeVideo(store,p,result);
  s.script='';
  const c=await storeVideo(store,p,result);
  expect((await store.exports.get(a.id))?.subtitles?.srt).toContain('The original words.');
  expect((await store.exports.get(b.id))?.subtitles?.vtt).toContain('A later script.');
  expect((await store.exports.get(c.id))?.subtitles).toEqual({srt:'',vtt:''});
  expect((await store.assets.get(a.assetId))?.name).toMatch(/\.webm$/);
});

test('a failed catalog save releases just the incomplete media entry',async()=>{
  const store=await openStore('video-full');
  const p=createProject();
  const existing=await storeVideo(store,p,result);
  const blocked={...store,exports:{...store.exports,put:async()=>{throw Error('Disk full');}}};
  await expect(storeVideo(blocked,p,result)).rejects.toThrow('Disk full');
  expect((await store.assets.list()).map(a=>a.id)).toEqual([existing.assetId]);
});
