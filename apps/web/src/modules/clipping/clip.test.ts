import { expect, test } from 'vitest';
import { defaults, frame, issue, limit, renderClips, type ClipDraft } from './clip.ts';
import { highlights } from './segments.ts';

const doc: ClipDraft = {
  ...defaults, end:1, style:1, crop:80,
  media: {name:'Test.webm',blob:new Blob(),width:960,height:540,video:true,seconds:121},
  cues: [{start:0,end:1,text:'Opening'},{start:60,end:61,text:'The right ingredients'}],
};

test('the crop slider only moves the cropped axis', () => {
  expect(frame(doc)).toMatchObject({width:720,height:1280,position:{x:.8,y:.5},axis:'horizontal'});
  expect(frame({...doc,shape:'16:9 Wide'})).toMatchObject({width:1280,height:720,axis:null,position:{x:.5,y:.5}});
  expect(frame({...doc,shape:'1:1 Square',media:{...doc.media!,width:540,height:960}}))
    .toMatchObject({width:720,height:720,position:{x:.5,y:.8},axis:'vertical'});
});

test('a keyword prioritises the matching caption and the selected length sets clip boundaries', () => {
  expect(highlights(doc.cues,'ingredients',121,limit('15 seconds'))).toEqual([
    {start:59,end:74,text:'The right ingredients'}, {start:0,end:15,text:'Opening'},
  ]);
});

test('validate every range before starting a batch, including caption coverage', async () => {
  const first = {start:0,end:1}, silent = {start:2,end:3};
  expect(issue(doc,first)).toBe('');
  expect(issue({...doc,style:0},silent)).toBe('');
  await expect(renderClips(doc,[first,silent],new AbortController().signal,()=>{})).rejects.toThrow(/no subtitles/);
  await expect(renderClips(doc,[first,{start:1,end:122}],new AbortController().signal,()=>{})).rejects.toThrow(/later end/);
  await expect(renderClips(doc,[first],AbortSignal.abort(),()=>{})).rejects.toMatchObject({name:'AbortError'});
});
