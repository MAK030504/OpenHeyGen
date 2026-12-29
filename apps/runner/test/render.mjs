import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runRender,validateRender} from '../src/render.mjs';

test('a local render requires a readable input, a supported output and a new file',async t=>{
  const root=await mkdtemp(join(tmpdir(),'render-check-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const input=join(root,'project.json');
  await assert.rejects(validateRender(input,'--plan'),/readable/);
  await writeFile(input,'{}');
  assert.equal(await validateRender(input,'--plan'),'plan');
  assert.equal(await validateRender(input,join(root,'Movie.MP4')),'mp4');
  assert.equal(await validateRender(input,join(root,'Movie.webm')),'webm');
  await assert.rejects(validateRender(input,join(root,'Movie.plan')),/MP4 or WebM/);
  await assert.rejects(validateRender(input,join(root,'nested','output.mp4')),/existing output folder/);
  const output=join(root,'Movie.mp4');
  await writeFile(output,'Keep');
  await assert.rejects(validateRender(input,output),/already exists/);
});

test('stopping before launch leaves no output and opens no browser',async t=>{
  const root=await mkdtemp(join(tmpdir(),'render-abort-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const input=join(root,'project.json');
  await writeFile(join(root,'index.html'),'example');
  await writeFile(input,'{}');
  const signal=AbortSignal.abort();
  await assert.rejects(runRender({root,input,destination:'--plan',signal,chromium:{launch:()=>assert.fail('browser launched')}}),{name:'AbortError'});
});
