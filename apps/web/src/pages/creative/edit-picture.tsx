import type { Asset } from '@openheygen/contracts';
import { Button, Modal, Notice, Slider } from '@openheygen/ui-theme';
import { useRef, useState, type PointerEvent } from 'react';
import { canEdit, makeEdit, rectangle, whole, type Region } from '../../lib/image-edit.ts';
import { useUrl } from '../../modules/common/files.tsx';
import { useApp } from '../../services.tsx';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { useTask } from '../common/use-task.ts';
import './edit-picture.css';

interface Props { initial?:Asset; saved:(asset:Asset)=>void; close:()=>void }
export function EditPicture({initial,saved,close}:Props) {
  const app=useApp(), task=useTask();
  const local=app.bound('image');
  const [pixel,choose]=useState(!canEdit(local) || !!initial?.width && initial.width===16);
  const [original,select]=useState(initial?.blob);
  const [name,rename]=useState(initial?.name??'Picture');
  const [prompt,describe]=useState('');
  const [strength,setStrength]=useState(.55);
  const [region,update]=useState<Region>(whole);
  const [partial,mask]=useState(false);
  const [edits,apply]=useState<Blob[]>([]);
  const [compare,slide]=useState(50);
  const anchor=useRef<[number,number]|null>(null);
  const current=edits.at(-1)??original;
  const [ratio,fit]=useState(1);
  const currentURL=useUrl(current),originalURL=useUrl(original);
  const point=(e:PointerEvent<HTMLDivElement>):[number,number]=>{
    const b=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];
  };
  function start(e:PointerEvent<HTMLDivElement>){
    if(!partial || task.busy || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    anchor.current=point(e);
  }
  function move(e:PointerEvent<HTMLDivElement>){
    if(!anchor.current || !e.isPrimary) return;
    const next=rectangle(...anchor.current,...point(e));
    if(next.w>=.01 && next.h>=.01) update(next);
  }
  function upload(file:File){
    void task.run(async()=>{
      const image=await cleanPicture(file);
      select(image); rename(file.name); apply([]); mask(false); update(whole);
    });
  }
  const run=()=>task.run(async({signal,onProgress})=>{
    const result=await makeEdit(current!,prompt,strength,partial?region:whole,pixel,local,signal,note=>onProgress({phase:'running',note}));
    signal.throwIfAborted();
    apply(previous=>[...previous.slice(-8),result]);
    slide(50);
  });
  const save=()=>task.run(async()=>{
    const asset=await app.store.addAsset({name:(name.slice(0,52)+' · Edit'),kind:'image',blob:edits.at(-1)!,creative:{kind:'image'}});
    saved(asset);
    close();
  });
  return <Modal title="Edit picture" width={720} open onClose={()=>{task.cancel();close();}}>
    <div className="pe-body">
      <div className="pg-row"><a href="#/imagine?kind=edit">Online editing models</a><a href="#/rates">Compare rates</a></div>
      {!initial?<label className="field">Reference image
        <input type="file" accept={PICTURE_TYPES.join(',')} disabled={task.busy} onChange={e=>{const f=e.currentTarget.files?.[0];if(f) upload(f);}}/>
      </label>:null}
      <div className="pe-row">
        <Button disabled={task.busy} aria-pressed={pixel} variant={pixel?'primary':'default'} onClick={()=>choose(true)}>Pixel art</Button>
        {canEdit(local)?<Button disabled={task.busy} aria-pressed={!pixel} variant={!pixel?'primary':'default'} onClick={()=>choose(false)}>Full detail</Button>:
          <a href="#/settings?stage=image">Set up full detail</a>}
      </div>
      <p className="small muted">{pixel?'Uses a 16 × 16 copy to guide pixel art. Up to 12 English words. First use may download 36 MB.':'Uses your local image model. Only the selected area is copied from the new result.'} The original stays unchanged.</p>
      {currentURL?<div className={'pe-preview'+(partial?' pe-mask':'')} style={{width:'min(100%, '+(36*ratio)+'vh, 420px)',aspectRatio:ratio,imageRendering:pixel?'pixelated':'auto'}} onPointerDown={start} onPointerMove={move}
        onPointerCancel={()=>{anchor.current=null;}} onLostPointerCapture={()=>{anchor.current=null;}}>
        <img src={currentURL} onLoad={e=>fit(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)} alt={edits.length?'Edited picture':'Reference picture'} draggable={false}/>
        {edits.length&&originalURL?<img className="pe-before" alt="Original" draggable={false} src={originalURL} style={{clipPath:'inset(0 '+(100-compare)+'% 0 0)'}}/>:null}
        {edits.length?<i className="pe-divider" style={{left:compare+'%'}}/>:null}
        {partial?<div className="pe-selection" style={{left:region.x*100+'%',top:region.y*100+'%',width:region.w*100+'%',height:region.h*100+'%'}}/>:null}
      </div>:null}
      {edits.length?<><Slider label="Compare original and edit" min={0} max={100} step={1} value={compare} format={n=>n+'% original'} onChange={slide}/>
        <div className="pe-row">
          <Button disabled={task.busy} onClick={()=>slide(100)}>Before</Button>
          <Button disabled={task.busy} onClick={()=>slide(0)}>After</Button>
          <Button disabled={task.busy} onClick={()=>{apply(edits.slice(0,-1));slide(0);}}>Undo edit</Button>
          <Button variant="primary" disabled={task.busy} onClick={()=>void save()}>Save a new picture</Button>
        </div></>:null}
      <fieldset disabled={task.busy}>
        <label><input type="checkbox" checked={partial} onChange={e=>{mask(e.target.checked);update({x:.25,y:.25,w:.5,h:.5});slide(0);}}/> Edit only a region</label>
        {partial?<><p className="small muted">Drag across the picture to select a rectangle, or adjust its edges below.</p>
          <div className="pe-edges">{(['x','y','w','h'] as const).map((key,i)=>{
            const limit=key==='x'?1-region.w:key==='y'?1-region.h:key==='w'?1-region.x:1-region.y;
            return <Slider key={key} label={['Left','Top','Width','Height'][i]!} min={i>1?1:0} max={Math.round(limit*100)} step={1}
              value={Math.round(region[key]*100)} format={v=>v+'%'} onChange={v=>update({...region,[key]:v/100})}/>;
          })}</div></>:null}
        <label className="field">Describe the edited picture
          <textarea className="input" maxLength={2000} rows={2} value={prompt} onChange={e=>describe(e.target.value)} placeholder="A red apple with a green leaf"/>
        </label>
        <Slider label="Change strength" min={.1} max={1} step={.05} value={strength} format={n=>Math.round(n*100)+'%'} onChange={setStrength}/>
      </fieldset>
      {task.error?<Notice tone="danger">{task.error}</Notice>:null}
      {task.busy?<div className="pe-row"><span role="status">{task.progress?.note??'Working…'}</span><Button onClick={task.cancel}>Stop</Button></div>
        :<Button variant="primary" disabled={!current || !prompt.trim()} onClick={()=>void run()}>{edits.length?'Edit this result':'Apply edit'}</Button>}
    </div>
  </Modal>;
}
