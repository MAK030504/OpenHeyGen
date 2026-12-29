import type { Media } from '../common/files.tsx';
import { canvas, dimensions } from '../common/convert.ts';
import { withVision } from '../common/vision.ts';
import type { Infer } from '../common/vision-models.ts';
import { processFrames } from '../common/process-frames.ts';

export function outputSize(media:Media,size:string) {
  const scale=size==='3×' ? 3 : size==='2×' ? 2 : 0;
  return scale ? {width:media.width*scale,height:media.height*scale} : dimensions(media,size);
}

export function sizeError(media:Media,size:string,neural:boolean) {
  const {width,height}=outputSize(media,size);
  const edge=Math.max(width,height), current=Math.max(media.width,media.height);
  if (media.video && (edge>3840 || width*height>3840*2160)) return 'Choose a smaller video output, up to 4K.';
  if (edge>7680 || width*height>7680*4320) return 'Choose a smaller picture output, up to 8K.';
  if (neural && (edge<=current || edge>3*current)) return 'Choose a size above the original and up to three times larger.';
  return '';
}

// Model Zoo ESPCN input [1,1,224,224], output [1,1,672,672]. Discard an eight-pixel
// input border so neighboring tiles see the same context across every internal seam.
const tile=224, pad=8, step=tile-2*pad;
const luma=(rgba:Uint8ClampedArray,i:number)=>.299*rgba[i]!+.587*rgba[i+1]!+.114*rgba[i+2]!;

export async function detailFrame(source:HTMLCanvasElement, target:CanvasRenderingContext2D,
  infer:Infer, sharp:number, signal:AbortSignal, tick?:(fraction:number)=>void) {
  const {width:w,height:h}=source;
  const small=canvas(tile,tile).getContext('2d',{willReadFrequently:true})!;
  const big=canvas(tile*3,tile*3).getContext('2d',{willReadFrequently:true})!;
  big.imageSmoothingQuality='high';
  const columns=Math.ceil(w/step), rows=Math.ceil(h/step);
  const scaleX=target.canvas.width/w, scaleY=target.canvas.height/h;
  for (let y=0; y<h; y+=step) for (let x=0; x<w; x+=step) {
    signal.throwIfAborted();
    small.clearRect(0,0,tile,tile);
    small.drawImage(source,pad-x,pad-y);
    const rgba=small.getImageData(0,0,tile,tile).data;
    const input=new Float32Array(tile*tile);
    for (let i=0;i<input.length;i++) input[i]=luma(rgba,4*i)/255;
    const result=await infer(input,[1,1,tile,tile]);
    if (result.length!==tile*tile*9) throw Error('Unexpected upscaler output. Try the quick upscaler.');
    big.clearRect(0,0,tile*3,tile*3);
    big.drawImage(small.canvas,0,0,tile*3,tile*3);
    const frame=big.getImageData(0,0,tile*3,tile*3);
    // Replace only luminance; keep the interpolated source chroma and alpha.
    for (let i=0;i<result.length;i++) {
      const pixel=4*i;
      const delta=(255*result[i]!-luma(frame.data,pixel))*(.4+sharp*.2);
      for (let channel=0;channel<3;channel++) frame.data[pixel+channel]!+=delta;
    }
    big.putImageData(frame,0,0);
    const right=Math.min(x+step,w), bottom=Math.min(y+step,h);
    const left=Math.round(scaleX*x), top=Math.round(scaleY*y);
    target.drawImage(big.canvas,pad*3,pad*3,(right-x)*3,(bottom-y)*3,
      left,top,Math.round(scaleX*right)-left,Math.round(scaleY*bottom)-top);
    tick?.(((y/step)*columns+x/step+1)/(rows*columns));
  }
}

export async function enhanceDetail(media:Media,options:{size:string;sharp:number;rate?:number;slow:number;interpolate:boolean},
  signal:AbortSignal,progress:(fraction:number)=>void) {
  const why=sizeError(media,options.size,true);
  if (why) throw Error(why);
  const {width,height}=outputSize(media,options.size);
  return withVision('Detail',signal,progress,async(infer,tick)=>{
    if (media.video) return processFrames(media,{...options,width,height},
      (source,target)=>detailFrame(source,target,infer,options.sharp,signal),signal,tick);
    const source=canvas(media.width,media.height),target=canvas(width,height);
    const image=await createImageBitmap(media.blob);
    try {source.getContext('2d')!.drawImage(image,0,0);} finally {image.close();}
    await detailFrame(source,target.getContext('2d')!,infer,options.sharp,signal,tick);
    signal.throwIfAborted();
    return new Promise<Blob>((resolve,reject)=>target.toBlob(blob=>{
      if (blob) resolve(blob); else reject(Error('Could not save the enlarged image. Choose a smaller size.'));
    },'image/png'));
  });
}
