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

test('the playback line stays clear of burned captions and never changes the downloadable WebVTT',async()=>{
  const {playbackText}=await import('../videos/track.ts');
  const store=await openStore('video-track');
  const p=createProject();
  p.scenes[0]!.script='First line.';
  p.captions={...p.captions,enabled:true,burnIn:true,y:.84};
  const bottom=await storeVideo(store,p,result);
  const {vtt,linePercent}=bottom.subtitles!;
  expect(vtt).not.toContain('line:');
  expect(playbackText(vtt,linePercent)).toContain('line:16%');
  expect(playbackText(vtt,-1)).toContain('line:80%');
  p.captions.y=.2;
  const top=await storeVideo(store,p,result);
  expect(playbackText(vtt,top.subtitles?.linePercent)).toContain('line:80%');
  p.captions.y=.9;
  p.captions.burnIn=false;
  const clean=await storeVideo(store,p,result);
  expect(playbackText(vtt,clean.subtitles?.linePercent)).toContain('line:80%');
});
