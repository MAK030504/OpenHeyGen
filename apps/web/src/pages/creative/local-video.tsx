import type { Aspect,Asset } from '@openheygen/contracts';
import { Button,Notice,Segmented } from '@openheygen/ui-theme';
import { useEffect,useRef,useState } from 'react';
import { useVideoSetup } from './video-setup.tsx';
import { localVideo } from '../../lib/local-video.ts';
import { useApp } from '../../services.tsx';
import { readExamplePhoto, saveShot, ShotResult, type InsertShot } from './local-video-result.tsx';
import { useMotionInput, type PhotoEdits } from './motion-input.ts';
import { cleanPicture,PICTURE_TYPES } from '../common/photo.ts';
import { progressText,useTask } from '../common/use-task.ts';

import { useTabDraft } from '../common/tab-draft.ts';
const initialShot = {seconds:3 as 3|4|5,ratio:'16:9' as Aspect,seed:'42'};
interface Props {
  id:string; text:string; onText:(text:string)=>void; active:boolean;
  requireImage?:boolean; onBusy?:(busy:boolean)=>void;
  insert?:InsertShot; selectedPicture?:string; aspect?:Aspect; edits?:PhotoEdits;
}
export function LocalVideo({id,text,onText,active,requireImage=false,onBusy,insert,selectedPicture,aspect,edits}:Props){
  const app=useApp(), task=useTask();
  const {pair,status,ready,setup,transferring,refresh}=useVideoSetup(active);
  const tab=useTabDraft(insert?'editor-shot':'creative-shot',initialShot,
    d=>[3,4,5].includes(d.seconds) && ['16:9','9:16','1:1'].includes(d.ratio) && /^\d{0,10}$/.test(d.seed));
  const {seconds,ratio,seed}=edits?.value ?? tab.draft;
  const patch=edits?.patch ?? tab.patch;
  const {frame:image,preview,choose,prepare,rights,approve}=useMotionInput(edits,onText);
  const input=useRef<HTMLInputElement>(null);
  const [result,save]=useState<Asset>();
  const [temporaryPin,pinFrame]=useState(true);
  const pin=edits?.value.pin ?? temporaryPin;
  const referenceMode = status?.supportsFirstFrame && pin ? 'first-frame' : status?.referenceMode;
  const textOnly = status?.supportsReference===false || referenceMode==='none';
  useEffect(()=>{ onBusy?.(task.busy); },[task.busy,onBusy]);
  async function upload(file?:File|string) {
    await task.run(async({signal})=>{
      const blob=typeof file==='string'?(await app.store.assets.get(file))?.blob:file ?? await readExamplePhoto(signal);
      if (!blob) throw Error('The selected picture is missing. Choose another one.');
      const reference=await cleanPicture(blob,{maxSide:1120});
      if(reference.size>4*1024**2) throw Error('Choose a smaller picture. Each reference must be under 4 MiB.');
      signal.throwIfAborted();
      choose({blob:reference,sourceId:typeof file==='string'?file:undefined,preparedForLocal:true},!file);
    });
  }
  const run=()=>task.run(async({signal,onProgress})=>{
    if(!/^\d{1,10}$/.test(seed)) throw Error('Enter a whole number for the variation.');
    if(requireImage && !image) throw Error('Add a photo to animate.');
    const reference=image && await prepare(app.store,true,signal);
    save(undefined);
    const blob=await localVideo(pair,{
      prompt:text,ratio:aspect??ratio,seconds,seed:Number(seed),
      ...(reference ? {images:[reference] as [string],referenceMode:referenceMode==='none'?undefined:referenceMode} : {}),
    },signal,note=>onProgress({phase:'running',note}),app.toast);
    signal.throwIfAborted();
    onProgress({phase:'downloading',note:'Checking and saving your clip…'});
    save(await saveShot(app.store,blob,text,aspect??ratio,seconds,signal));
  });
  if(!active) return null;
  return <div className="cr-card cr-local-video">
    {setup}
    <div className="pg-row"><a href="#/imagine?kind=video">Online video models</a><a href="#/rates">Compare rates</a></div>
    {!pair.token && <a href="#/workflows">Try a narrated postcard in this browser</a>}
    <div className="cr-image-kind">
      {textOnly?<span className="small muted">This model only accepts text. Update ComfyUI, then <Button disabled={task.busy} onClick={refresh}>Check again</Button></span>:<>
        <input ref={input} aria-label="Video reference" hidden type="file" accept={PICTURE_TYPES.join(',')} disabled={task.busy}
          onChange={e=>{const file=e.target.files?.[0];if(file) void upload(file);e.target.value='';}}/>
        <Button disabled={task.busy} onClick={()=>input.current?.click()}>{requireImage?'Choose a photo':'Add a reference'}</Button>
        {selectedPicture && <Button disabled={task.busy} onClick={()=>void upload(selectedPicture)}>Use selected picture</Button>}
        {requireImage && !image && <Button disabled={task.busy} onClick={()=>void upload()}>Use example photo</Button>}
      </>}
      {image?<>{preview && <img width="64" height="54" style={{objectFit:'contain'}} src={preview} alt="Video reference"/>}
        <Button disabled={task.busy} onClick={()=>choose()}>Remove reference</Button></>:null}
    </div>
    {image && !textOnly && !edits?.blocked && <>
      {status?.supportsFirstFrame && status.referenceMode==='guide' && <label>
        <input type="checkbox" checked={pin} disabled={task.busy} onChange={e=>edits?edits.patch({pin:e.target.checked}):pinFrame(e.target.checked)}/> Start on this picture
      </label>}
      {referenceMode==='first-frame'?<p>Your picture sets the opening frame. The edges may be cropped to fit.</p>:
        referenceMode==='guide'?<p>Your picture guides the scene. The opening frame can differ.</p>:null}
      <label><input type="checkbox" disabled={task.busy} checked={rights} onChange={e=>approve(e.target.checked)}/> I have permission to animate this image and everyone in it.</label>
    </>}
    <label htmlFor={id}>Describe your shot</label>
    <textarea id={id} disabled={task.busy} maxLength={2000} placeholder="A folded paper sailboat glides across a pond in the morning light." value={text} onChange={e=>onText(e.target.value)}/>
    <div className="cr-foot">
      <label className="cr-variant">Variation <input disabled={task.busy} inputMode="numeric" maxLength={10} value={seed} onChange={e=>patch({seed:e.target.value})}/></label>
      <fieldset style={{display:'contents'}} disabled={task.busy}>
        <Segmented label="Length" value={String(seconds)} options={[3,4,5].map(value=>({value:String(value),label:value+'s'}))} onChange={v=>patch({seconds:Number(v) as 3|4|5})}/>
        {aspect ? <span>Project shape · {aspect}</span> : <Segmented label="Shape" value={ratio} options={(['16:9','9:16','1:1'] as const).map(value=>({value,label:value}))} onChange={ratio=>patch({ratio})}/>}
      </fieldset>
      <button className="cr-go" disabled={transferring || !task.busy && (!ready || !text.trim() || requireImage && !image || !!image && (!rights || textOnly))} onClick={task.busy?task.cancel:()=>void run()}>{transferring?'Downloading…':task.busy?'Stop':'Generate'}</button>
    </div>
    <p role="status" className="small muted">{task.busy && !transferring?progressText(task.progress,'Starting…'):'Silent clip · Add narration in Studio'}</p>
    {task.error?<Notice tone="danger">{task.error}</Notice>:null}
    {result && <ShotResult asset={result} busy={task.busy} insert={insert}/>}
  </div>;
}
