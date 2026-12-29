import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { Scorm12API, Scorm2004API } from 'scorm-again';
import { createProject } from '@openheygen/studio-core';
import { unzipSync, strFromU8 } from 'fflate';
import { coursePackage } from '../src/editor/course/package.ts';

for (const version of ['1.2','2004'] as const) it('launches the packaged code in SCORM '+version+' and counts only watched intervals', async () => {
  const project = createProject();
  project.scenes[0]!.quiz = {question:'Continue?', explanation:'', answers:[{label:'Yes',correct:true},{label:'No',correct:false}]};
  const zip = await coursePackage(project, new Blob(['media'], {type:'video/mp4'}), {version,threshold:70});
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  const read = (key:string) => strFromU8(files[key]!);
  const payload = JSON.parse(read('index.html').match(/id="lesson">([^<]+)/)![1]!);
  expect(read('imsmanifest.xml')).toContain('href="video.mp4"');
  expect(read('video.mp4')).toEqual('media');
  function launch(previous?:Record<string,unknown>) {
    const settings = {logLevel:5 as const};
    const lms = version === '1.2' ? new Scorm12API(settings) : new Scorm2004API(settings);
    if (previous) lms.loadFromJSON(previous);
    const readValue = (key:string) => lms instanceof Scorm12API ? lms.LMSGetValue(key) : lms.GetValue(key);
    const intervals:number[][] = [];
    const video = Object.assign(new EventTarget(), {currentTime:0, duration:10, played:{
      get length(){return intervals.length;}, start:(i:number)=>intervals[i]![0], end:(i:number)=>intervals[i]![1],
    }});
    const status={textContent:''};
    const frame = new EventTarget();
    const runtime = runInNewContext(read('pipwerks.js')+'\n'+read('lms.js')+'\nconnectCourse(payload,video,status)', {
      payload,video,status,window:{parent:{[version==='1.2'?'API':'API_1484_11']:lms}},addEventListener:frame.addEventListener.bind(frame),
    });
    return {readValue,video,intervals,status,runtime,close:()=>frame.dispatchEvent(new Event('pagehide'))};
  }
  const first=launch();
  expect(first.runtime).toBeTruthy();
  first.intervals.push([0,2],[1,4]);
  first.video.currentTime=9;
  first.video.dispatchEvent(new Event('seeked'));
  expect(first.status.textContent).toContain('40% watched');
  const score=version==='1.2'?'cmi.core.score.raw':'cmi.score.raw';
  first.runtime.grade(0,false);
  expect(Number(first.readValue(score))).toBe(0);
  first.runtime.grade(0,true);
  expect(Number(first.readValue(score))).toBe(100);
  const suspend_data=first.readValue('cmi.suspend_data');
  const location=first.readValue(version==='1.2'?'cmi.core.lesson_location':'cmi.location');
  first.close();
  const saved=version==='1.2'?{core:{lesson_location:location},suspend_data}:{location,suspend_data};
  const next=launch(saved);
  expect(next.runtime.resume).toBe(9);
  next.intervals.push([3,7]);
  next.runtime.save();
  expect(next.status.textContent).toContain('70% watched · Complete');
  expect(next.readValue(version==='1.2'?'cmi.core.lesson_status':'cmi.completion_status')).toEqual(version==='1.2'?'passed':'completed');
  next.close();
  payload.revision='revision-2';
  const updated=launch(saved);
  expect(updated.runtime.resume).toBe(0);
  updated.runtime.save();
  expect(updated.status.textContent).toContain('0% watched');
  updated.close();
});
