import { expect, test } from 'vitest';
import type { ImageElement } from '@openheygen/contracts';
import { audibleParts, clipAudio, videoAt, videoDefaults } from '../src/video-timing.ts';
import { createScene } from '../src/project.ts';
import { sceneDuration } from '../src/captions.ts';

const video = { ...videoDefaults(6)!, inSec:2, outSec:3.5, volume:.25 };
const layer:ImageElement = {
  id:'fruit', type:'image', assetId:'poster', clipAssetId:'recording', video, name:'Fruit',
  x:0,y:0,w:1,h:1,from:.25,to:.75,
};
const scene = { ...createScene(), script:'Here is the first tree in our orchard. It grows a delicious apple every year. Birds live near the branches.' };
const duration = sceneDuration(scene);

test('legacy video layers stay muted while a trimmed excerpt holds its last frame or loops',()=>{
  expect(videoDefaults(Infinity)).toBeUndefined();
  expect(videoDefaults(5.3)).toEqual({durationSec:5.3,inSec:0,outSec:5.3,volume:0,loop:false,fit:'fit'});
  expect(videoAt(undefined,2)).toEqual({offset:2,frozen:false});
  expect(videoAt(video,0)).toEqual({offset:2,frozen:false});
  expect(videoAt(video,1)).toEqual({offset:3,frozen:false});
  expect(videoAt(video,1.5)).toEqual({offset:3.46,frozen:true});
  expect(videoAt({...video,loop:true},3.25)).toEqual({offset:2.25,frozen:false});
  expect(clipAudio(scene,{...layer,video:undefined},0,0)).toBeNull();
  expect(clipAudio(scene,{...layer,hidden:true},0,0)).toBeNull();
});

test('audio honors source in and out points independently of destination timing, pause and seek',()=>{
  const start=12+duration*.25;
  expect(clipAudio(scene,layer,12,0)).toEqual({delay:start,offset:2,length:1.5,loop:false,volume:.25,loopStart:2,loopEnd:3.5});
  expect(clipAudio(scene,layer,12,start+.5)).toMatchObject({delay:0,offset:2.5,length:1});
  expect(clipAudio(scene,layer,12,start+1.5)).toBeNull();
  const repeat={...layer,video:{...video,loop:true}};
  const seek=clipAudio(scene,repeat,12,start+1.75)!;
  expect(seek.offset).toBeCloseTo(2.25);
  expect(seek.length).toBeCloseTo(duration*.5-1.75);
  expect(clipAudio(scene,repeat,12,12+duration)).toBeNull();
});

test('a shorter audio stream leaves silent gaps on every pass, including a seek into silence',()=>{
  const plan={delay:0,offset:.5,length:3,loop:true,volume:1,loopStart:.5,loopEnd:1.5};
  const parts = [...audibleParts(plan,1)];
  expect(parts.map(p=>[p.delay,p.offset,p.length,p.loop])).toEqual([[0,.5,.5,false],[1,.5,.5,false],[2,.5,.5,false]]);
  expect([...audibleParts({...plan,offset:1.25,length:.5},1)]).toMatchObject([{delay:.25,offset:.5,length:.25}]);
  expect([...audibleParts(plan,2)]).toEqual([plan]);
  expect([...audibleParts(plan,.4)]).toEqual([]);
});
