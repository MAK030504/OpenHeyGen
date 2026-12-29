import { expect, test } from 'vitest';
import { createProject } from '@openheygen/studio-core';
import { frameStyle, applyStyle } from './style.ts';
test('clip analysis estimates the palette and frame change and applies them to the layout', ()=>{
  const clip = frameStyle(720,1280,180,[new Uint8ClampedArray([0,0,0,255]),new Uint8ClampedArray([120,40,90,255])]);
  expect(clip).toEqual({aspect:'9:16',color:'#3c142d',seconds:120,moving:true});
  const p = createProject(); applyStyle(p,{clip},false);
  expect(p.scenes[0]?.layout.zoom).toBe(true);
  expect(p.scenes[0]?.background).toEqual({kind:'color',color:'#3c142d'});
  expect(()=>frameStyle(1,1,0,[])).toThrow();
});
