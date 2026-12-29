import { expect, test } from 'vitest';
import { buildSrt, buildTimeline } from '@openheygen/studio-core';
import { selectedSlides } from '../slides/outline.ts';
import { placePicture, slideProject } from '../slides/project.ts';

test('slide preview and Studio share layout, timing, visible text and timed narration', () => {
  const slides = selectedSlides([
    {heading:'Not shown',body:'',script:'Leave out',excluded:true},
    {heading:'Two',body:'Picture on left',script:'The second page.',picture:new Blob(['image']),pictureLeft:true,seconds:8},
    {heading:'Three',body:'Last page',script:'The third page.',seconds:2},
  ]);
  const project = slideProject('A lesson', slides);
  const scene = project.scenes[0]!;
  placePicture(scene,slides[0]!,{name:'Slide image',id:'photo',width:900,height:1600});
  expect(buildTimeline(project)).toMatchObject({duration:10,sceneStarts:[0,8]});
  expect(buildSrt(project)).toContain('00:00:08,000 --> 00:00:10,000\nThe third page.');
  expect(scene.elements[0]).toMatchObject({type:'image',assetId:'photo'});
  expect(scene.elements[0]!.x + scene.elements[0]!.w).toBeLessThanOrEqual(.4);
  expect(scene.elements[2]).toMatchObject({type:'text',text:'Two',x:.46});
  expect(scene.elements[3]).toMatchObject({type:'text',text:'Picture on left',x:.46});
  expect(buildSrt(project)).not.toContain('Leave out');
  expect(()=>slideProject('Empty',[])).toThrow(/Include at least one slide/);
});
