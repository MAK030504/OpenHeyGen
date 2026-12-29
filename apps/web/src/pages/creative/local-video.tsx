import type { Aspect,Asset } from '@openheygen/contracts';
import { Button,Notice,Segmented } from '@openheygen/ui-theme';
import { useState } from 'react';
import { dataUrl,videoLayer } from '../../editor/video-layer.ts';
import { useVideoSetup } from './video-setup.tsx';
import { localVideo } from '../../lib/local-video.ts';
import { inspect } from '../../modules/common/files.tsx';
import { useApp,useAssetUrl } from '../../services.tsx';
import { draftProject,openNew } from '../common/projects.ts';
import { cleanPicture,PICTURE_TYPES } from '../common/photo.ts';
import { progressText,useTask } from '../common/use-task.ts';

import { useTabDraft } from '../common/tab-draft.ts';
const initialShot = {seconds:3 as 3|4|5,ratio:'16:9' as Aspect,seed:'42'};
interface Props { id:string; text:string; onText:(text:string)=>void; active:boolean }
export function LocalVideo({id,text,onText,active}:Props){
  const app=useApp(), task=useTask();
  const {pair,status,ready,setup,transferring}=useVideoSetup(active);
  const {draft:{seconds,ratio,seed},patch}=useTabDraft('creative-shot',initialShot,
    d=>[3,4,5].includes(d.seconds) && ['16:9','9:16','1:1'].includes(d.ratio) && /^\d{0,10}$/.test(d.seed));
  const [image,setImage]=useState('');
  const [rights,confirmRights]=useState(false);
  const [result,save]=useState<{asset:Asset;ratio:Aspect;duration:number}>();
  const url=useAssetUrl(result?.asset.id);
  async function upload(file:File) {
    setImage('');confirmRights(false);
    await task.run(async({signal})=>{
      const reference=await cleanPicture(file,{maxSide:1120});
      if(reference.size>4*1024**2) throw Error('Choose a smaller picture. Each reference must be under 4 MiB.');
      const picture=await dataUrl(reference);
      signal.throwIfAborted();
      setImage(picture);
    });
  }
  const run=()=>task.run(async({signal,onProgress})=>{
    if(!/^\d{1,10}$/.test(seed)) throw Error('Enter a whole number for the variation.');
    if(image && !rights) throw Error('Confirm permission for the reference first.');
    const blob=await localVideo(pair,{prompt:text,ratio,seconds,seed:Number(seed),...(image?{images:[image] as [string]}:{})},signal,
      note=>onProgress({phase:'running',note}));
    signal.throwIfAborted();
    const name=text.trim().slice(0,60);
    const video=await inspect(blob,name);
    const expected=ratio==='16:9'?16/9:ratio==='9:16'?9/16:1;
    if(Math.abs(video.width/video.height-expected)>.12 || Math.abs(video.seconds-seconds)>.6)
      throw Error('The video came back with a different length or shape. Check this model in the local studio.');
    signal.throwIfAborted();
    const asset=await app.store.addAsset({kind:'video',blob,name,creative:{kind:'video',aspect:ratio}});
    save({asset,ratio,duration:video.seconds});
  });
  const edit=()=>task.run(async({signal})=>{
    if(!result) return;
    const {asset,ratio}=result;
    const project=draftProject({title:asset.name,aspect:ratio});
    const layer=await videoLayer(app.store,project,asset.name,asset.blob,asset.id);
    signal.throwIfAborted();
    project.scenes[0]!.elements.push(layer);
    await openNew(app.store,project);
  });
  if(!active) return null;
  return <div className="cr-card cr-local-video">
    {setup}
    <div className="pg-row"><a href="#/imagine?kind=video">Online video models</a><a href="#/rates">Compare rates</a></div>
    <div className="cr-image-kind">
      {status?.supportsReference===false?<span className="small muted">Text only. Remove any picture or update ComfyUI and check again.</span>:null}
      {status?.referenceMode==='first-frame'?<span className="small muted">Your picture sets the opening frame.</span>:null}
      <label className="btn">Add a reference<input aria-label="Video reference" hidden type="file" accept={PICTURE_TYPES.join(',')} disabled={task.busy || status?.supportsReference===false}
        onChange={e=>{const file=e.target.files?.[0];if(file) void upload(file);e.target.value='';}}/></label>
      {image?<><img width="64" height="54" style={{objectFit:'contain'}} src={image} alt="Video reference"/>
        <Button disabled={task.busy} onClick={()=>{setImage('');confirmRights(false);}}>Remove reference</Button></>:null}
    </div>
    {image?<label><input type="checkbox" checked={rights} onChange={e=>confirmRights(e.target.checked)}/> I have permission to animate this image and everyone in it.</label>:null}
    <label htmlFor={id}>Describe your shot</label>
    <textarea id={id} maxLength={2000} placeholder="A folded paper sailboat glides across a pond in the morning light." value={text} onChange={e=>onText(e.target.value)}/>
    <div className="cr-foot">
      <label className="cr-variant">Variation <input inputMode="numeric" maxLength={10} value={seed} onChange={e=>patch({seed:e.target.value})}/></label>
      <Segmented label="Length" value={String(seconds)} options={[3,4,5].map(value=>({value:String(value),label:value+'s'}))} onChange={v=>patch({seconds:Number(v) as 3|4|5})}/>
      <Segmented label="Shape" value={ratio} options={(['16:9','9:16','1:1'] as const).map(value=>({value,label:value}))} onChange={ratio=>patch({ratio})}/>
      <button className="cr-go" disabled={transferring || !task.busy && (!ready || !text.trim() || !!image && (!rights || status?.supportsReference===false))} onClick={task.busy?task.cancel:()=>void run()}>{transferring?'Downloading…':task.busy?'Stop':'Generate'}</button>
    </div>
    <p role="status" className="small muted">{task.busy && !transferring?progressText(task.progress,'Starting…'):'Silent clip · Add narration in Studio'}</p>
    {task.error?<Notice tone="danger">{task.error}</Notice>:null}
    {result && url?<div className="cr-shot-result">
      <video controls playsInline src={url}/>
      <p>Saved in Media · {result.duration.toFixed(1)} s</p>
      <a href={url} download={'shot.'+(result.asset.blob.type==='video/webm'?'webm':'mp4')}>Download video</a>
      <Button disabled={task.busy} onClick={()=>void edit()}>Edit as B-roll in Studio</Button>
    </div>:null}
  </div>;
}
