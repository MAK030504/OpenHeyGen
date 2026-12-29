import {afterEach,expect,it,vi} from 'vitest';
import {browserWriter,setBrowserWriter} from '../src/adapters/browser-writer.ts';
import {context} from './helpers.ts';

afterEach(()=>setBrowserWriter(undefined));
const write = browserWriter.script!.write;

it('uses a local writer with explicit paragraph boundaries and truthful progress',async()=>{
  const mock=vi.fn();
  const {ctx,progress}=context(mock,{});
  setBrowserWriter(async({prompt,system,maxTokens,onProgress})=>{
    expect(prompt).toBe('An orchard tour.');
    expect(system).toContain('each slide');
    expect(system).toContain('33 words');
    expect(maxTokens).toBeGreaterThan(40);
    onProgress(12,'Downloading writer');
    onProgress(100,'Writing');
    return '1. Apples ripen. We pick them.\n\n2. We pack them.';
  });
  const result=await write({instruction:' An orchard tour. ',format:'slides',targetSeconds:15},ctx);
  expect(result.scenes).toEqual(['Apples ripen. We pick them.','We pack them.']);
  expect(progress).toEqual([
    {phase:'downloading',fraction:0.12,note:'Downloading writer · 12%'},
    {phase:'running',fraction:1,note:'Writing'},
  ]);
  expect(mock).not.toHaveBeenCalled();
});

it('keeps single-paragraph narration editable by sentence and declines empty results',async()=>{
  const {ctx}=context(vi.fn(),{});
  setBrowserWriter(async()=> 'First sentence. A second one!');
  expect((await write({instruction:'A short script.'},ctx)).scenes).toEqual(['First sentence.','A second one!']);
  setBrowserWriter(async()=> ' ');
  await expect(write({instruction:'Another script.'},ctx)).rejects.toMatchObject({code:'unknown'});
});

it('rejects unsupported languages, empty or oversized input, and cancellation before inference',async()=>{
  const {ctx,stop}=context(vi.fn(),{});
  const writer=vi.fn();
  setBrowserWriter(writer);
  for(const req of [{instruction:'   '},{instruction:'hi',language:'French'},{instruction:'x'.repeat(4801)}]){
    await expect(write(req,ctx)).rejects.toThrow();
  }
  stop.abort();
  await expect(write({instruction:'test'},ctx)).rejects.toMatchObject({name:'AbortError'});
  expect(writer).not.toHaveBeenCalled();
});

it('ignores a model reply after the user has cancelled',async()=>{
  const {ctx,stop}=context(vi.fn(),{});
  setBrowserWriter(async()=>{stop.abort();return 'Ignored response.';});
  await expect(write({instruction:'test'},ctx)).rejects.toMatchObject({name:'AbortError'});
});
