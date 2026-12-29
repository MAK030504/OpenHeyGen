import { motionAt, restingMotion } from '@openheygen/studio-core';
import type { Media } from './files.tsx';
import { canvas } from './convert.ts';
import { cutSound, inputTracks, withFrames } from './media-input.ts';
import { trimTimes } from './media-times.ts';
import { encodeFrames } from './media-export.ts';

/** Tween opacity between adjacent presentation timestamps, including variable-rate clips. */
export function frameMix(frames:number[], index:number, time:number) {
  const from=frames[index]!, until=frames[index+1];
  if (until===undefined || time<=from || until<=from) return 0;
  return motionAt([{...restingMotion(),curve:'linear',at:from,opacity:0},{...restingMotion(),at:until}],time).opacity;
}
type Transform = (source:HTMLCanvasElement, target:CanvasRenderingContext2D)=>Promise<void>;
interface Options {width:number;height:number;rate?:number;slow?:number;interpolate?:boolean}

export async function processFrames(media:Media,{width,height,rate,slow=1,interpolate}:Options,
  transform:Transform,signal:AbortSignal,progress:(fraction:number)=>void) {
  const {frames,audio:original,audioStart}=await inputTracks(media,signal,slow===1);
  const samples=trimTimes(frames,0,media.seconds,1);
  if (interpolate && (!samples || samples.length<2))
    throw Error('Could not find adjacent frames. Turn off blending or use another video.');
  const audio=original && cutSound(original,audioStart,0,media.seconds);
  const times=rate ? undefined : samples?.map(t=>t*slow);
  const total=media.seconds*slow;
  const fps=rate ?? (times ? Math.min(240,Math.max(1,times.length/total)) : 24);
  const source=canvas(media.width,media.height), target=canvas(width,height);
  const g=source.getContext('2d')!, out=target.getContext('2d')!;
  return withFrames(media,signal,frame=>{
    let index=0;
    const draw=async(time:number)=>{
      const at=time/slow;
      if (interpolate && samples) {
        while (index+1<samples.length && samples[index+1]!<=at) index++;
        const mix=frameMix(samples,index,at);
        g.drawImage(await frame(samples[index]!+.00001),0,0);
        if (mix>0) {
          g.globalAlpha=mix;
          g.drawImage(await frame(samples[index+1]!+.00001),0,0);
          g.globalAlpha=1;
        }
      } else g.drawImage(await frame(at+.00001),0,0);
      await transform(source,out);
    };
    return encodeFrames({canvas:target,total,fps,audio,times,draw,signal,progress});
  });
}
