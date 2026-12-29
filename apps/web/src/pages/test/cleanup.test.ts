import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { clean, fillers, keepRanges, levels, pauses, RATE, sourceTimes, splice } from '../cleanup/speech.ts';
import { speexEngine } from '../cleanup/speex.ts';
import { publicScreen, screenPath } from '../platform/routes.ts';

const binary = new Uint8Array(readFileSync('node_modules/@sapphi-red/speex-preprocess-wasm/dist/speex.wasm')).buffer;
const signal = new AbortController().signal;

test('Speech Cleanup is reachable without taking over the workspace Apps route', () => {
  expect(screenPath('recording-cleanup')).toBe('#/tool/recording-cleanup');
  expect(publicScreen('tool','recording-cleanup')).toBe('recording-cleanup');
  expect(publicScreen('apps','ai-speech-cleanup')).toBe('recording-cleanup');
  expect(publicScreen('apps',null)).toBeUndefined();
});
test('pause timing keeps 100 ms of room on both sides', () => {
  const audio = new Float32Array(RATE*3).fill(.25);
  audio.fill(0,RATE,2*RATE);
  expect(pauses(levels(audio),.5,-38)).toEqual([{start:1.1,end:1.9,label:'Pause'}]);
  expect(pauses(levels(audio),1.2,-38)).toEqual([]);
  expect(pauses(levels(new Float32Array(RATE)),.5,-40)).toEqual([]);
});
test('filler suggestions preserve sentences and avoid oversized and invalid cues', () => {
  const input = ['um','UH…','You know,','Do you know them?','human','Hmm','um'].map((text,i)=>({text,start:i,end:i+.2}));
  input[5]!.end = 7;
  expect(fillers(input,6).map(c=>c.start)).toEqual([0,1,2]);
});
test('overlapping edits share exact audio boundaries and monotonic video timestamps', () => {
  const plan = keepRanges([{start:1.5,end:2,label:'second'},{start:1,end:1.6,label:'first'}],RATE*3);
  expect(plan.length).toBe(RATE*2);
  const times = [...sourceTimes(plan,.1,.1)];
  expect(times).toHaveLength(48);
  expect(times[0]).toBeCloseTo(.1);
  expect(times[24]).toBeCloseTo(2.1);
  expect(times[47]).toBeCloseTo(3.1-1/24);
  const before = new Float32Array(RATE*3).fill(.12);
  const result = splice(before,plan,false);
  expect(result[RATE]).toBe(0);
  expect(result[RATE-1]).toBe(0);
  expect(result[RATE+300]).toBeCloseTo(.12);
  expect(before[RATE]).toBeCloseTo(.12);
});
test('impossible cuts are rejected before processing', () => {
  for (const [start,end] of [[0,1],[.2,.1],[NaN,.5],[0,3],[-1,.5]] as const)
    expect(()=>keepRanges([{start,end,label:'retake'}],RATE)).toThrow();
});
test('the real Speex WebAssembly reduces stationary noise without changing the source or duration', async () => {
  let seed = 17;
  const input = Float32Array.from({length:2*RATE+137},()=>{seed=seed*16807%2147483647;return .01*(seed/1073741824-1);});
  const original = input.slice();
  const result = await clean(input,[],24,false,signal,speexEngine(binary));
  const energy = (samples:Float32Array) => samples.subarray(RATE).reduce((sum,v)=>sum+v*v,0);
  expect(result.audio.length).toBe(input.length);
  expect(energy(result.audio)).toBeLessThan(energy(original)*.3);
  expect(energy(result.audio)).toBeGreaterThan(0);
  expect(input.every((v,i)=>v===original[i])).toBe(true);
});
test('Speex delay compensation keeps a late transient at the same sample after flushing', async () => {
  const input = new Float32Array(2*RATE+213);
  input[input.length-88]=.8;
  const result = await speexEngine(binary)(input,RATE,18,signal);
  expect(result.indexOf(result.reduce((a,b)=>Math.max(a,b),0))).toBe(input.length-88);
});
test('bypass skips the replaceable filter, cancellation and wrong filter length stop the edit',async()=>{
  const input = new Float32Array(RATE).fill(.01);
  const engine = vi.fn(async()=>new Float32Array(1));
  expect((await clean(input,[],0,true,signal,engine)).audio[12]).toBeCloseTo(.04);
  expect(engine).not.toHaveBeenCalled();
  await expect(clean(input,[],18,true,signal,engine)).rejects.toThrow(/length/);
  await expect(clean(input,[],18,false,AbortSignal.abort(),engine)).rejects.toThrow();
  expect(engine).toHaveBeenCalledTimes(1);
});
