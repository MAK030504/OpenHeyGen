import type { Infer, Request, Reply, VisionModel } from './vision-models.ts';

/** One inference at a time. Closing the worker cancels model download and active WASM calls. */
export async function withVision<T>(model:VisionModel, signal:AbortSignal, progress:(n:number)=>void,
  work:(infer:Infer,tick:(n:number)=>void)=>Promise<T>) {
  signal.throwIfAborted();
  const worker=new Worker(new URL('./vision-worker.ts',import.meta.url),{type:'module'});
  const send=(request:Request)=>new Promise<Float32Array>((resolve,reject)=>{
    signal.throwIfAborted();
    const abort=()=>reject(signal.reason);
    const clear=()=>signal.removeEventListener('abort',abort);
    signal.addEventListener('abort',abort,{once:true});
    worker.onerror=()=>{clear();reject(Error('Could not start the image model. Try again in a recent Chrome.'));};
    worker.onmessage=({data}:MessageEvent<Reply>)=>{
      if ('progress' in data) {progress(data.progress*.05);return;}
      clear();
      if ('error' in data) reject(Error(data.error));
      else resolve('result' in data ? data.result : new Float32Array());
    };
    worker.postMessage(request,'input' in request ? [request.input.buffer] : []);
  });
  try {
    await send({model});
    signal.throwIfAborted();
    return await work((input,dims)=>send({input,dims}),n=>progress(.05+.95*n));
  } finally {worker.terminate();}
}
