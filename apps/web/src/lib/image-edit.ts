import type { BoundProvider } from '@openheygen/studio-core';
import { dataUrl } from '../editor/video-layer.ts';
import { canvas } from '../modules/common/convert.ts';
import { makeSprite } from './pixel/client.js';

export interface Region { x:number; y:number; w:number; h:number }
export const whole:Region={x:0,y:0,w:1,h:1};
export function rectangle(x1:number,y1:number,x2:number,y2:number):Region {
  const clamp=(x:number)=>Math.min(1,Math.max(0,x));
  const left=clamp(Math.min(x1,x2)),top=clamp(Math.min(y1,y2));
  return {x:left,y:top,w:clamp(Math.max(x1,x2))-left,h:clamp(Math.max(y1,y2))-top};
}
export function canEdit(source:BoundProvider|null) {
  return !!source?.adapter.image?.edit && source.adapter.manifest.location==='local' && !!source.adapter.imageRunner &&
    !source.adapter.imageRunner.keyVariable && !!source.credentials.model;
}
const png=(image:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>
  image.toBlob(file=>file ? resolve(file) : reject(Error('Try a smaller reference image.')),'image/png'));

export async function makeEdit(
  original:Blob, prompt:string, strength:number, region:Region, pixel:boolean, source:BoundProvider|null,
  signal:AbortSignal, progress:(note:string)=>void,
  options: { protect?:boolean; editor?:(image:string,prompt:string,signal:AbortSignal,progress:(note:string)=>void)=>Promise<Blob> } = {},
) {
  if(!prompt.trim()) throw Error('Describe the result you want.');
  if(pixel && prompt.trim().split(/\s+/).length>12) throw Error('Describe the object in up to 12 English words.');
  if(!pixel && !options.editor && !canEdit(source)) throw Error('Choose a local image model in AI Sources.');
  const picture=await createImageBitmap(original);
  try {
    const {width,height}=picture;
    const x=Math.round(region.x*width), y=Math.round(region.y*height);
    const w=Math.round((region.x+region.w)*width)-x,h=Math.round((region.y+region.h)*height)-y;
    if(w<1 || h<1) throw Error('Select a larger area.');
    if(width*height>16*1024**2) throw Error('Resize the picture to at most 16 megapixels before editing.');
    const reference=canvas(pixel?16:Math.min(1024,Math.max(width,height)),pixel?16:Math.min(1024,Math.max(width,height)));
    const ctx=reference.getContext('2d')!;
    const side=reference.width;
    // Letterbox full-detail input to avoid the runner's automatic center crop.
    const scale=side/Math.max(width,height);
    const src=pixel ? {x:0,y:0,w:16,h:16} : {x:(side-width*scale)/2,y:(side-height*scale)/2,w:width*scale,h:height*scale};
    if(!pixel){ctx.fillStyle='#888';ctx.fillRect(0,0,side,side);}
    ctx.drawImage(picture,src.x,src.y,src.w,src.h);
    signal.throwIfAborted();
    progress(options.editor ? 'Preparing portrait…' : 'Editing on this device…');
    const edited=pixel ? await makeSprite({
      prompt,signal,reference:{rgba:ctx.getImageData(0,0,16,16).data,strength,region},
      onProgress:(percent,note)=>progress(note+' · '+percent+'%'),
    }) : options.editor ? await options.editor(await dataUrl(await png(reference)),prompt,signal,progress) : (await source!.adapter.image!.edit!(
      {prompt,aspect:'1:1',strength,image:await dataUrl(await png(reference))},
      {credentials:source!.credentials,signal},
    )).image;
    signal.throwIfAborted();
    const result=await createImageBitmap(edited);
    try{
      const sheet=canvas(width,height),g=sheet.getContext('2d')!;
      g.drawImage(picture,0,0);
      g.beginPath();
      if (options.protect) g.rect(0,0,width,height);
      g.rect(x,y,w,h);
      g.clip('evenodd');
      g.clearRect(0,0,width,height);
      g.imageSmoothingEnabled=!pixel;
      const sx=result.width/side,sy=result.height/side;
      g.drawImage(result,src.x*sx,src.y*sy,src.w*sx,src.h*sy,0,0,width,height);
      return await png(sheet);
    }finally { result.close(); }
  }finally { picture.close(); }
}
