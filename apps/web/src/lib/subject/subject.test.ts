import {expect,it} from 'vitest';
import {adjustedAlpha,findSubject,renderSubject} from './subject.ts';

it('keeps mask endpoints fixed and adjusts intermediate edge coverage monotonically',()=>{
  for(const edge of [-120,-40,-5,0,5,40,120]){
    const ramp=Array.from({length:256},(_,a)=>adjustedAlpha(a,edge));
    expect(ramp[0]).toBe(0);
    expect(ramp[255]).toBe(255);
    expect(ramp.every((n,i)=>!i||n>=ramp[i-1]!)).toBe(true);
  }
  expect(adjustedAlpha(127,40)).toBeLessThan(127);
  expect(adjustedAlpha(127,-40)).toBeGreaterThan(127);
  expect(adjustedAlpha(127,0)).toBe(127);
});

it('stops before image decoding, model loading or incomplete mask rendering',async()=>{
  await expect(findSubject(new Blob(),{signal:AbortSignal.abort(),progress:()=>{}})).rejects.toMatchObject({name:'AbortError'});
  await expect(renderSubject(new Blob(),new Uint8ClampedArray(100),0,false)).rejects.toThrow(/mask/);
});
