import type { Aspect } from '@openheygen/contracts';
import type { Pair } from './device.ts';

const model='wan-t2v';
export interface VideoStatus {
  supportsReference?:boolean; supportsFirstFrame?:boolean; referenceMode?:'guide'|'first-frame'|'none';
  model:string; name:string; canInstall?:boolean; installing?:boolean; ready:boolean; installed:boolean; gb:number; license:string; reason:string;
}
export interface VideoRequest {
  prompt:string; ratio:Aspect; seconds:3|4|5; seed:number;
  images?:[string]; referenceMode?:'guide'|'first-frame';
}
interface Reply { id?:unknown; state?:unknown; phase?:unknown; model?:unknown; installing?:unknown; video?:unknown; error?:unknown }
const wait=(signal:AbortSignal)=>new Promise<void>((resolve,reject)=>{
  signal.throwIfAborted();
  const stop=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},1800);
  signal.addEventListener('abort',stop,{once:true});
});

async function send(pair:Pair,body:Record<string,unknown>,signal:AbortSignal) {
  if(!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(pair.origin) || !pair.token) throw Error('Open the local studio on your computer first.');
  signal.throwIfAborted();
  let response:Response;
  try{
    response=await fetch(pair.origin+'/local-video',{
      method:'POST',headers:{Authorization:'Bearer '+pair.token,'Content-Type':'application/json'},
      credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(60_000)]),
      body:JSON.stringify({...body,model}),
    });
  } catch {
    signal.throwIfAborted();
    throw Error('The local video service did not respond. Reopen the studio and try again.');
  }
  if(response.status===401) throw Error('Reopen the studio to reconnect this computer.');
  if(response.status===404) throw Error('Use the latest desktop launcher for local video.');
  if(!response.ok && body.action==='cancel-install') throw Error('The download may still be running. Reopen the latest desktop launcher and check again.');
  if(response.status===409 && body.action==='install') throw Error('Wait for the current job to finish, then try the download again.');
  if(response.status===409) throw Error('Let the current job finish, then try again.');
  if(!response.ok && body.action==='cancel') throw Error('Open the local video queue and stop this clip there.');
  if(!response.ok) throw Error('Check the local video model and available memory, then try again.');
  const result:unknown=await response.json().catch(()=>null);
  if(!result || typeof result!=='object' || Array.isArray(result) || 'error' in result && result.error)
    throw Error('The computer could not complete this video. Check the model and try a shorter shot.');
  return result as Reply;
}

export async function inspectVideo(pair:Pair,signal:AbortSignal):Promise<VideoStatus>{
  const status=await send(pair,{action:'inspect'},signal) as Partial<VideoStatus>;
  if(status.model!==model || typeof status.name!=='string' || typeof status.ready!=='boolean' ||
     (status.installing!==undefined && typeof status.installing!=='boolean') ||
     typeof status.installed!=='boolean' || typeof status.gb!=='number' || !Number.isFinite(status.gb) ||
     status.gb<=0 || typeof status.reason!=='string' || status.license!=='Apache-2.0')
    throw Error('Update the local studio and check the free video model again.');
  return status as VideoStatus;
}
export async function installVideo(pair:Pair,signal:AbortSignal):Promise<VideoStatus> {
  const status=await inspectVideo(pair,signal);
  if (status.installed || status.installing) return status;
  if (status.canInstall!==true) throw Error('The free video model cannot be installed on this computer right now.');
  const result=await send(pair,{action:'install'},signal);
  return {...status, installing:result.installing===true};
}
export async function cancelVideoInstall(pair:Pair) {
  const result=await send(pair,{action:'cancel-install'},AbortSignal.timeout(15_000));
  if(result.model!==model || result.installing!==false)
    throw Error('Could not confirm that the video download stopped. Check the local studio and try again.');
}
export function decodeVideo(url:unknown){
  const fail=()=>Error('The local tool did not return a playable video. Try a shorter shot.');
  if(typeof url!=='string' || url.length>140_000_000 || !/^data:video\/(mp4|webm);base64,/.test(url)) throw fail();
  const type=url.slice(5,url.indexOf(';'));
  const encoded=url.slice(url.indexOf(',')+1);
  let raw:string;
  try { raw=atob(encoded); } catch { throw fail(); }
  if(raw.length<64 || (type==='video/mp4'?raw.slice(4,8)!=='ftyp':!raw.startsWith('\x1a\x45\xdf\xa3'))) throw fail();
  return new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type});
}

export async function localVideo(
  pair:Pair, request:VideoRequest, signal:AbortSignal,
  note:(message:string)=>void, warn?:(message:string)=>void,
) {
  if(!Number.isSafeInteger(request.seed) || request.seed<0 || request.seed>2147483647) throw Error('Choose a variation between 0 and 2147483647.');
  if(!request.prompt.trim() || request.prompt.length>2000 || !['16:9','9:16','1:1'].includes(request.ratio) || ![3,4,5].includes(request.seconds))
    throw Error('Describe a shot between 3 and 5 seconds.');
  if(request.images && (request.images.length!==1 || request.images[0].length>Math.ceil(4*1024**2/3)*4+24 ||
      !/^data:image\/(png|jpeg|webp);base64,/.test(request.images[0]))) throw Error('Choose a smaller JPEG, PNG or WebP reference.');
  note('Checking your computer…');
  const status=await inspectVideo(pair,signal);
  if(request.images?.length && status.supportsReference===false) throw Error('Remove the picture or update ComfyUI and check again.');
  if (request.referenceMode && (!request.images?.length || (request.referenceMode !== status.referenceMode &&
    !(request.referenceMode === 'first-frame' && status.supportsFirstFrame))))
    throw Error('The video model changed. Check again and reselect the picture.');
  if(!status.ready || !status.installed) throw Error('Finish setting up the local video model first.');
  note('Starting the video…');
  // Finish reading the submission ticket even after Stop so the new job can be cancelled by id.
  signal.throwIfAborted();
  const {id}=await send(pair,{...request,prompt:request.prompt.trim(),action:'submit'},AbortSignal.timeout(60_000));
  if(typeof id!=='string'||!id.trim() || id.length>256) throw Error('The video service did not return a job. Check the local queue.');
  const start=Date.now();
  let pending=true;
  try{
    for(let i=0;i<1200;++i){
      signal.throwIfAborted();
      const {state,video,phase}=await send(pair,{action:'status',id},signal);
      if(state==='completed'){ pending=false; return decodeVideo(video); }
      if(state==='cancelled'){ pending=false; throw Error('The video was cancelled on this computer.'); }
      if(state==='failed'){ pending=false; throw Error('The local render failed. Try a shorter shot or close other apps.'); }
      if(state!=='pending') throw Error('Check the video queue on this computer before trying again.');
      const label=phase==='queued'?'Waiting in the video queue':'Rendering on this device';
      note(label+' · '+Math.round((Date.now()-start)/1000)+' s');
      await wait(signal);
    }
    throw Error('The render timed out. Check the local queue before trying again.');
  }finally{
    if(pending) {
      try { await send(pair,{action:'cancel',id},AbortSignal.timeout(15_000)); }
      catch {
        const message='The clip may still be running. Open the local video queue to check and stop it.';
        if(warn) warn(message);
        else throw Error(message);
      }
    }
  }
}
