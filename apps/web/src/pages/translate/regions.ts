import { wrapText } from '@openheygen/studio-core';
import { canvas } from '../../modules/common/convert.ts';
import type { Media } from '../../modules/common/files.tsx';

export interface Region {
  left:number; top:number; width:number; height:number;
  from:number; until:number;
  source:string; text:string; ink:string; fill:string;
}
export type PaintText = (ctx:CanvasRenderingContext2D,t:number)=>void;

export function bounded(region:Region, media:Pick<Media,'width'|'height'|'seconds'>):Region {
  const limit=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(n,hi));
  const left=limit(Math.round(region.left),0,media.width-1);
  const top=limit(Math.round(region.top),0,media.height-1);
  return {
    ...region,left,top,
    width:limit(Math.round(region.width),1,media.width-left),
    height:limit(Math.round(region.height),1,media.height-top),
    from:limit(region.from,0,media.seconds),until:limit(region.until,0,media.seconds)
  };
}

export function invalidRegion(r:Region) {
  return !r.text.trim() || !(r.until>r.from) || r.width<10 || r.height<10 ||
    !Number.isFinite(r.left+r.top+r.width+r.height+r.from+r.until);
}

/** A separate canvas per rectangle physically clips all drawing to those pixels.
 * Use identical PNG tiles in the portable player and in the video renderer. */
function tile(r:Region) {
  const result=canvas(r.width,r.height), ctx=result.getContext('2d')!;
  ctx.fillStyle=r.fill;
  ctx.fillRect(0,0,r.width,r.height);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle=r.ink;
  let size=Math.floor(Math.min(r.height*.72,160));
  let lines:string[];
  do {
    ctx.font=`600 ${size}px system-ui,sans-serif`;
    const fitted=wrapText(r.text,r.width*.93,value=>ctx.measureText(value).width);
    lines=fitted.lines;
    if (!fitted.broken && lines.length*size*1.18<=r.height*.97 || size<=1) break;
    size=Math.max(1,Math.floor(size*.9));
  } while(size>0);
  if (lines.length*size*1.18>r.height) throw Error('This translation is too long for its box. Enlarge it or shorten the text.');
  lines.forEach((line,i)=>ctx.fillText(line,r.width/2,r.height/2+(i-(lines.length-1)/2)*size*1.18,r.width*.93));
  return result;
}

export function paintRegions(regions:Region[]):PaintText {
  const ready = new Map<Region,HTMLCanvasElement>();
  let pixels = 0;
  return (ctx,time)=>{
    for(const r of regions) {
      if (invalidRegion(r)) throw Error('Complete each text box and check its start and end times.');
      if(time<r.from || time>=r.until) continue;
      if (!ready.has(r)) {
        // Keep a bounded tile cache when long clips contain many large titles.
        if (pixels+r.width*r.height>16_000_000) { ready.clear(); pixels=0; }
        ready.set(r,tile(r));
        pixels+=r.width*r.height;
      }
      ctx.drawImage(ready.get(r)!,r.left,r.top);
    }
  };
}

/** Preserve every original video and audio byte. The player displays only
 * fixed-size image tiles on top, so no user-supplied text enters the HTML. */
export async function overlayPlayer(media:Media,regions:Region[],signal:AbortSignal,progress:(n:number)=>void) {
  const {Zip,ZipPassThrough,strToU8}=await import('fflate');
  const chunks:BlobPart[]=[];
  const zip=new Zip((err,bytes)=>{
    if(err) throw err;
    chunks.push(new Uint8Array(bytes));
  });
  const add=(name:string)=>{
    const entry=new ZipPassThrough(name);
    zip.add(entry);
    return entry;
  };
  const ext=media.blob.type.includes('webm')?'webm':media.blob.type.includes('quicktime')?'mov':'mp4';
  const file='video.'+ext;
  const source=add(file);
  for (let i=0;i<media.blob.size;i+=1024*1024) {
    signal.throwIfAborted();
    const data=new Uint8Array(await media.blob.slice(i,i+1024*1024).arrayBuffer());
    source.push(data);
    progress(.8*(i+data.length)/media.blob.size);
  }
  source.push(new Uint8Array(),true);
  const tags:string[]=[];
  for(const [i,r] of regions.entries()){
    signal.throwIfAborted();
    if (invalidRegion(r)) throw Error('Check the replacement text and timing before exporting.');
    const image=tile(r);
    const blob=await new Promise<Blob>((resolve,reject)=>image.toBlob(value=>value?resolve(value):reject(Error('Unable to save this text box.'))));
    const name='label-'+i+'.png';
    add(name).push(new Uint8Array(await blob.arrayBuffer()),true);
    tags.push(`<img hidden alt="" src="${name}" data-from="${Number(r.from)}" data-until="${Number(r.until)}"
      style="left:${100*r.left/media.width}%;top:${100*r.top/media.height}%;width:${100*r.width/media.width}%;height:${100*r.height/media.height}%">`);
    progress(.8+.19*(i+1)/regions.length);
  }
  add('index.html').push(strToU8(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Translated video</title><style>body{margin:0;background:#111;display:grid;place-items:center;min-height:100vh}
main{position:relative;width:min(100vw,${100*media.width/media.height}vh)}video{display:block;width:100%}img{position:absolute;pointer-events:none}</style>
<main><video controls playsinline src="${file}" controlslist="nofullscreen" disablepictureinpicture></video>${tags.join('')}</main>
<script>const v=document.querySelector('video'),images=document.querySelectorAll('img');
function update(t){for (const el of images) el.hidden=!(t>=Number(el.dataset.from)&&t<Number(el.dataset.until))}
for(const event of ['loadedmetadata','timeupdate','seeked'])v.addEventListener(event,()=>update(v.currentTime));
if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(function show(_,frame){update(frame.mediaTime);v.requestVideoFrameCallback(show)});
update(0);</script>`),true);
  zip.end();
  signal.throwIfAborted();
  progress(1);
  return new Blob(chunks,{type:'application/zip'});
}
