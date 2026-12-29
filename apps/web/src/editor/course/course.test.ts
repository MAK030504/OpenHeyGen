import { expect, it } from 'vitest';
import { createProject, createScene } from '@openheygen/studio-core';
import { strFromU8, unzipSync } from 'fflate';
import { branches, sceneMap } from '../interactive.ts';
import { coursePackage, updateAddress } from './package.ts';

it('maps loops, skipped scenes and deleted destinations, preserving jumps across reorder', () => {
  const project = createProject(), first = project.scenes[0]!, second = createScene(), last = createScene();
  project.scenes.push(second, last);
  first.interactions = [{label:'Finish',target:last.id}];
  last.interactions = [{label:'Again',target:first.id}];
  expect(sceneMap(project)).toEqual([
    {targets:['2'], loop:true, skipped:false}, {targets:['2'], loop:false, skipped:true},
    {targets:['0'], loop:true, skipped:false},
  ]);
  project.scenes.splice(1, 1);
  expect(branches(project)[0]!.actions[0]!.destination).toBe(1);
  project.scenes.pop();
  expect(sceneMap(project)[0]!.targets).toEqual([undefined]);
  expect(() => branches(project)).toThrow(/missing destination/);
});

it('separates an updating course from its published content, including all media and no private notes', async () => {
  const p = createProject();
  p.title = 'Hello & <world>';
  p.scenes[0]!.script = 'private production notes';
  const video = new Blob(['payload'], { type:'video/webm' });
  const options = {version: '2004' as const, threshold: 75, update: 'https://example.org/course.json'};
  const unzip = async (update: boolean) => unzipSync(new Uint8Array(await (await coursePackage(p, video, options, update)).arrayBuffer()));
  const course = await unzip(false), publish = await unzip(true);
  expect(strFromU8(course['imsmanifest.xml']!)).toContain('Hello &amp; &lt;world&gt;');
  expect(strFromU8(course['index.html']!)).toContain(options.update);
  expect(course['video.webm']).toBeUndefined();
  expect(strFromU8(publish['video.webm']!)).toBe('payload');
  expect(strFromU8(publish['course.json']!)).not.toContain('private production notes');
  const revision = JSON.parse(strFromU8(publish['course.json']!)).revision;
  expect(JSON.parse(strFromU8((await unzip(true))['course.json']!)).revision).not.toEqual(revision);
  for (const url of ['javascript:alert(1)', 'http://example.org/course.json', 'https://guest:pass@example.org/course.json'])
    expect(() => updateAddress(url)).toThrow(/HTTPS/);
});

it('validates hosted addresses and exports a learner package without rendering another video', async () => {
  const project = createProject();
  const options = {version:'1.2' as const, threshold:70, update:'https://example.org/safety/course.json'};
  const blob = await coursePackage(project,null,options);
  expect(Object.keys(unzipSync(new Uint8Array(await blob.arrayBuffer()))).sort()).toEqual(['imsmanifest.xml','index.html','lms.js','pipwerks.js']);
  expect(() => updateAddress(options.update+'?token=secret')).toThrow(/HTTPS/);
  await expect(coursePackage(project,null,{...options,threshold:0})).rejects.toThrow(/percentage/);
  await expect(coursePackage(project,null,{...options,update:undefined})).rejects.toThrow(/WebM/);
});
