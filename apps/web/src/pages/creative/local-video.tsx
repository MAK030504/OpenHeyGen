import type { Aspect,Asset } from '@openheygen/contracts';
import { Button,Notice,Segmented } from '@openheygen/ui-theme';
import { hasConsent } from '@openheygen/studio-core';
import { useEffect,useRef,useState } from 'react';
import { dataUrl } from '../../editor/video-layer.ts';
import { installVideo,inspectVideo,localVideo,type VideoStatus } from '../../lib/local-video.ts';
import { useApp } from '../../services.tsx';
import { exampleMotion, readExamplePhoto, saveShot, ShotResult, type InsertShot } from './local-video-result.tsx';
import { cleanPicture,PICTURE_TYPES } from '../common/photo.ts';
import { progressText,useTask } from '../common/use-task.ts';

import { useTabDraft } from '../common/tab-draft.ts';
const initialShot = {seconds:3 as 3|4|5,ratio:'16:9' as Aspect,seed:'42'};
interface Props {
  id:string; text:string; onText:(text:string)=>void; active:boolean;
  requireImage?:boolean; onBusy?:(busy:boolean)=>void;
  insert?:InsertShot; selectedPicture?:string; aspect?:Aspect;
}
export function LocalVideo({id,text,onText,active,requireImage=false,onBusy,insert,selectedPicture,aspect}:Props){
  const app=useApp(), task=useTask();
  const runner=app.providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable);
  const {origin='',token=''}=app.credentialsFor(runner?.manifest.id??'');
  const [status,report]=useState<VideoStatus>();
  const [error,fail]=useState('');
  const [retry,check]=useState(0);
  const {draft:{seconds,ratio,seed},patch}=useTabDraft(insert?'editor-shot':'creative-shot',initialShot,
    d=>[3,4,5].includes(d.seconds) && ['16:9','9:16','1:1'].includes(d.ratio) && /^\d{0,10}$/.test(d.seed));
  const [transfer,showTransfer]=useState<number>();
  const [image,setImage]=useState('');
  const [sourceId,setSourceId]=useState<string>();
  const input=useRef<HTMLInputElement>(null);
  const [rights,confirmRights]=useState(false);
  const [result,save]=useState<Asset>();
  const [pin,pinFrame]=useState(true);
  const referenceMode = status?.supportsFirstFrame && pin ? 'first-frame' : status?.referenceMode;
  const textOnly = status?.supportsReference===false || referenceMode==='none';
  useEffect(()=>{ onBusy?.(task.busy); },[task.busy,onBusy]);
  useEffect(()=>{
    if(!active) return;
    fail('');report(undefined);
    if(!token || !origin) return;
    const ctrl=new AbortController();
    void inspectVideo({origin,token},ctrl.signal).then(s=>{if(!ctrl.signal.aborted) report(s);})
      .catch(e=>{if(!ctrl.signal.aborted) fail(e.message);});
    return ()=>ctrl.abort();
  },[active,token,origin,retry]);
  async function upload(file?:File|string) {
    setImage('');confirmRights(false);
    await task.run(async({signal})=>{
      const blob=typeof file==='string'?(await app.store.assets.get(file))?.blob:file ?? await readExamplePhoto(signal);
      if (!blob) throw Error('The selected picture is missing. Choose another one.');
      const reference=await cleanPicture(blob,{maxSide:1120});
      if(reference.size>4*1024**2) throw Error('Choose a smaller picture. Each reference must be under 4 MiB.');
      const picture=await dataUrl(reference);
      signal.throwIfAborted();
      if (!file) onText(exampleMotion);
      setSourceId(typeof file==='string'?file:undefined);
      setImage(picture);
    });
  }
  const download=()=>task.run(async({signal})=>{
    if(!runner?.imageRunner) throw Error('Open the desktop studio first.');
    try{
      showTransfer(0);
      await installVideo({origin,token},signal);
      while(!signal.aborted){
        const next=await runner.imageRunner.status({credentials:{origin,token},signal});
        if(next.error) throw Error('The download stopped. Check available space and your connection, then try again.');
        if(!next.installing) break;
        showTransfer(next.progress);
        await new Promise(resolve=>setTimeout(resolve,1500));
      }
    }finally{ showTransfer(undefined);check(n=>n+1); }
  });
  const ready=status?.ready && status.installed && !!token;
  const run=()=>task.run(async({signal,onProgress})=>{
    if(!/^\d{1,10}$/.test(seed)) throw Error('Enter a whole number for the variation.');
    if(requireImage && !image) throw Error('Add a photo to animate.');
    if(image && !rights) throw Error('Confirm permission for the reference first.');
    if(image && sourceId && (!await app.store.assets.get(sourceId) ||
        (await app.store.avatars.list()).some(a=>a.photoAssetId===sourceId && !hasConsent(a))))
      throw Error('The saved photo or permission changed. Choose an approved first frame.');
    save(undefined);
    const blob=await localVideo({origin,token},{
      prompt:text,ratio:aspect??ratio,seconds,seed:Number(seed),
      ...(image ? {images:[image] as [string],referenceMode:referenceMode==='none'?undefined:referenceMode} : {}),
    },signal,note=>onProgress({phase:'running',note}),app.toast);
    signal.throwIfAborted();
    onProgress({phase:'downloading',note:'Checking and saving your clip…'});
    save(await saveShot(app.store,blob,text,aspect??ratio,seconds,signal));
  });
  if(!active) return null;
  return <div className="cr-card cr-local-video">
    <div className="cr-image-kind">
      <strong>{status?.name??'Local video'} · Free</strong>
      {status?<span className="small muted">{status.gb} GB · {status.license}</span>:null}
    </div>
    {app.checking || token && !status && !error ? <p role="status">Checking your computer…</p>:
      !token?<p>Open the desktop studio to make a video on your computer. <a href="#/settings?stage=image">Set up this computer</a> or <a href="#/workflows">Try a narrated postcard in this browser</a></p>:
      !ready?<><p role="status">{error || status?.reason || 'Start the local video service, then try again.'}</p>
      {transfer!==undefined?<div className="qs-transfer" role="status">
        <strong>Downloading video model · {Math.round(transfer)}%</strong>
        <progress aria-label="Video download progress" max={100} value={transfer}/>
      </div>:<>
        {status?.canInstall===true && !status.installed?<Button disabled={task.busy} onClick={()=>void download()}>Download video model · {status.gb} GB</Button>:null}
        {!status?.canInstall && <a href="#/settings?stage=image">Set up this computer</a>}
        <Button disabled={task.busy} onClick={()=>check(n=>n+1)}>Check again</Button>
      </>}</>:<p className="small muted">Ready on this device. Your description stays on this computer.</p>}
    <div className="cr-image-kind">
      {textOnly?<span className="small muted">This model only accepts text. Update ComfyUI, then <Button disabled={task.busy} onClick={()=>check(n=>n+1)}>Check again</Button></span>:<>
        <input ref={input} aria-label="Video reference" hidden type="file" accept={PICTURE_TYPES.join(',')} disabled={task.busy}
          onChange={e=>{const file=e.target.files?.[0];if(file) void upload(file);e.target.value='';}}/>
        <Button disabled={task.busy} onClick={()=>input.current?.click()}>{requireImage?'Choose a photo':'Add a reference'}</Button>
        {selectedPicture && <Button disabled={task.busy} onClick={()=>void upload(selectedPicture)}>Use selected picture</Button>}
        {requireImage && !image && <Button disabled={task.busy} onClick={()=>void upload()}>Use example photo</Button>}
      </>}
      {image?<><img width="64" height="54" style={{objectFit:'contain'}} src={image} alt="Video reference"/>
        <Button disabled={task.busy} onClick={()=>{setImage('');confirmRights(false);}}>Remove reference</Button></>:null}
    </div>
    {image && !textOnly && <>
      {status?.supportsFirstFrame && status.referenceMode==='guide' && <label>
        <input type="checkbox" checked={pin} disabled={task.busy} onChange={e=>pinFrame(e.target.checked)}/> Start on this picture
      </label>}
      {referenceMode==='first-frame'?<p>Your picture sets the opening frame. The edges may be cropped to fit.</p>:
        referenceMode==='guide'?<p>Your picture guides the scene. The opening frame can differ.</p>:null}
      <label><input type="checkbox" disabled={task.busy} checked={rights} onChange={e=>confirmRights(e.target.checked)}/> I have permission to animate this image and everyone in it.</label>
    </>}
    <label htmlFor={id}>Describe your shot</label>
    <textarea id={id} disabled={task.busy} maxLength={2000} placeholder="A folded paper sailboat glides across a pond in the morning light." value={text} onChange={e=>onText(e.target.value)}/>
    <div className="cr-foot">
      <label className="cr-variant">Variation <input disabled={task.busy} inputMode="numeric" maxLength={10} value={seed} onChange={e=>patch({seed:e.target.value})}/></label>
      <fieldset style={{display:'contents'}} disabled={task.busy}>
        <Segmented label="Length" value={String(seconds)} options={[3,4,5].map(value=>({value:String(value),label:value+'s'}))} onChange={v=>patch({seconds:Number(v) as 3|4|5})}/>
        {aspect ? <span>Project shape · {aspect}</span> : <Segmented label="Shape" value={ratio} options={(['16:9','9:16','1:1'] as const).map(value=>({value,label:value}))} onChange={ratio=>patch({ratio})}/>}
      </fieldset>
      <button className="cr-go" disabled={transfer!==undefined || !task.busy && (!ready || !text.trim() || requireImage && !image || !!image && (!rights || textOnly))} onClick={task.busy?task.cancel:()=>void run()}>{transfer!==undefined?'Downloading…':task.busy?'Stop':'Generate'}</button>
    </div>
    <p role="status" className="small muted">{task.busy && transfer===undefined?progressText(task.progress,'Starting…'):'Silent clip · Add narration in Studio'}</p>
    {task.error?<Notice tone="danger">{task.error}</Notice>:null}
    {result && <ShotResult asset={result} busy={task.busy} insert={insert}/>}
  </div>;
}
