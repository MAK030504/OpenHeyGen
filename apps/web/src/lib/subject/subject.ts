/** Adapted from OpenFal's local subject finder, including the rembg U²-Net image transform. */
function plane(width:number,height:number){
  const canvas=document.createElement('canvas');
  Object.assign(canvas,{width,height});
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('This browser could not prepare a picture.');
  return ctx;
}
interface Options {signal:AbortSignal;progress:(message:string)=>void}
export async function findSubject(source:Blob,{signal,progress}:Options):Promise<Uint8ClampedArray>{
  signal.throwIfAborted();
  const image=await createImageBitmap(source);
  const preview=plane(320,320);
  try{
    if(image.width*image.height>6000000||Math.max(image.width,image.height)>4096)
      throw Error('Choose a picture up to 6 megapixels and 4,096 pixels per side.');
    preview.fillStyle='#fff';
    preview.fillRect(0,0,320,320);
    preview.drawImage(image,0,0,320,320);
  } finally{image.close();}
  signal.throwIfAborted();
  const data=preview.getImageData(0,0,320,320).data;
  const worker=new Worker(new URL('./subject-worker.js',import.meta.url),{type:'module'});
  let stop=()=>{};
  try{
    return await new Promise((resolve,reject)=>{
      stop=()=>reject(signal.reason);
      signal.addEventListener('abort',stop,{once:true});
      worker.onerror=()=>reject(Error('Cannot start the background remover. Try refreshing Studio.'));
      worker.onmessage=({data})=>{
        if(data.error)reject(Error(data.error));
        else if(data.alpha instanceof Uint8ClampedArray&&data.alpha.length===320*320)resolve(data.alpha);
        else if(data.stage)progress(data.stage+(data.value>0&&data.value<1?' '+Math.round(data.value*100)+'%':''));
        else reject(Error('No usable mask returned. Try a different picture.'));
      };
      worker.postMessage(data,[data.buffer]);
    });
  }finally{
    signal.removeEventListener('abort',stop);
    worker.terminate();
  }
}

/** Symmetric edge adjustment. Black and white mask endpoints never move. */
export function adjustedAlpha(value:number,trim:number){
  const a=value/255;
  return Math.min(255,Math.max(0,Math.round(255*(a-4*Math.max(-.4,Math.min(.4,trim/100))*a*(1-a)))));
}
export async function renderSubject(source:Blob,mask:Uint8ClampedArray,trim:number,matte:boolean,preview=false):Promise<Blob>{
  if(mask.length!==320*320)throw Error('The mask is incomplete. Run background removal again.');
  const image=await createImageBitmap(source);
  try{
    const scale=preview?Math.min(1,480/Math.max(image.width,image.height)):1;
    const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale));
    const small=plane(320,320);
    const pixels=small.createImageData(320,320);
    for(let i=0;i<mask.length;i++){
      const value=adjustedAlpha(mask[i]!,trim);
      if(matte)pixels.data[4*i]=pixels.data[4*i+1]=pixels.data[4*i+2]=value;
      pixels.data[4*i+3]=matte?255:value;
    }
    small.putImageData(pixels,0,0);
    const out=plane(w,h);
    if(!matte){
      out.drawImage(image,0,0,w,h);
      out.globalCompositeOperation='destination-in';
    }
    out.imageSmoothingQuality='high';
    out.drawImage(small.canvas,0,0,w,h);
    const result=await new Promise<Blob|null>(resolve=>out.canvas.toBlob(resolve,'image/png'));
    if(!result)throw Error('Could not save the cutout. Choose a smaller picture.');
    return result;
  }finally{image.close();}
}
