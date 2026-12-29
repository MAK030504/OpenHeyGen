import type { Avatar } from '@openheygen/contracts';
import { checkPermission, permitted } from '@openheygen/studio-core';
import { Button, Modal, Notice, Slider } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { canEdit, makeEdit, whole } from '../../lib/image-edit.ts';
import { EditBar, OpenEdit, useEdits } from '../../modules/common/edits.tsx';
import { useUrl } from '../../modules/common/files.tsx';
import { useApp, useAssetUrl } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { useTask } from '../common/use-task.ts';
import { saveLook } from './appearance.ts';
import { CameraPortrait } from './camera.tsx';
import { remoteLook, usePortraitService } from './portrait-service.tsx';

const examples = ['Navy jacket over a white shirt', 'A warm, bright kitchen with plants', 'Raincoat in a city park at dusk'];
export function AvatarLook({ avatar, close, onSaved }: {avatar:Avatar; close:()=>void; onSaved?:(a:Avatar)=>void}) {
  const app = useApp();
  const source = app.bound('image');
  const task = useTask();
  const id = 'portrait-variation-' + avatar.id;
  const edits = useEdits({
    name: avatar.name.slice(0,66) + ' · New look', prompt:'', strength:.35, photo:undefined as Blob | undefined,
    protect:true, region:{x:.3,y:.08,w:.4,h:.46}, remote:false,
  });
  const {name,prompt,strength,photo,protect,region,remote} = edits.value;
  const [camera, setCamera] = useState(false);
  const [approved, setApproved] = useState(false);
  const [send, setSend] = useState(false);
  const service = usePortraitService(remote);
  const original = useAssetUrl(avatar.photoAssetId);
  const url = useUrl(photo);
  useEffect(()=>{setApproved(false);},[photo]);
  useEffect(()=>{setSend(false);},[remote,avatar.id]);
  const changed = (fields: Partial<typeof edits.value>) => edits.patch({...fields, photo:undefined});
  const generate = () => task.run(async ({signal,onProgress})=>{
    await checkPermission(app.store,avatar,'derive');
    const asset = await app.store.assets.get(avatar.photoAssetId);
    if (!asset) throw Error('Add the original portrait again.');
    if (remote && (!service.ready || !send)) throw Error('Confirm permission to send the photo.');
    const next = await makeEdit(asset.blob,
      'Keep this person, facial features, pose, head position and framing exactly as pictured. Change only the clothing or setting described. '+prompt.trim(),
      strength, protect ? region : whole, false, source, signal, note=>onProgress({phase:'running',note}),
      {protect, editor:remote ? remoteLook : undefined});
    await checkPermission(app.store,avatar,'derive');
    signal.throwIfAborted();
    edits.patch({photo:next});
  });
  const save = (asFile=false) => task.run(async()=>{
    if (!photo || !approved || !name.trim()) return;
    await checkPermission(app.store,avatar,'derive');
    if (asFile) return download(photo,fileName(name,photo.type === 'image/jpeg'?'jpg':'png'));
    const next = await saveLook(app.store,avatar,name,photo);
    onSaved?.(next);
    close();
    app.toast('Saved a new look');
  });
  return <Modal title={'Another look for ' + avatar.name} open onClose={()=>{task.cancel();close();}} width={650}>
    {!permitted(avatar,'derive') ? <Notice tone="warn">Allow edited versions in <a href="#/avatars" onClick={close}>Avatars → Permissions</a> first.</Notice> :
    <div className="pg-stack">
      <p>Change the outfit or background and keep the original portrait.</p>
      <div style={{display:'flex',gap:12,justifyContent:'center',alignItems:'center'}}>
        {original && <div style={{position:'relative',maxWidth:'47%',width:'fit-content'}}>
          <img style={{maxWidth:'100%',maxHeight:210,display:'block'}} src={original} alt="Original portrait"/>
          {protect && !photo && <div aria-label="Protected face" style={{position:'absolute',border:'2px solid white',outline:'1px solid black',
            left:region.x*100+'%',top:region.y*100+'%',width:region.w*100+'%',height:region.h*100+'%'}}/>}
        </div>}
        {url && <img style={{maxWidth:'47%',maxHeight:210}} src={url} alt="New look"/>}
      </div>
      <EditBar edits={edits} id={id} data={edits.value} disabled={task.busy}/>
      <OpenEdit<typeof edits.value> id={id} disabled={task.busy} load={async data=>{
        await checkPermission(app.store,avatar,'derive');
        setApproved(false); setSend(false); edits.reset(data);
      }}/>
      <fieldset className="pg-set" disabled={task.busy}>
        <div className="pg-row">
          <label className="field">Another photo of the same person
            <input className="input" type="file" accept={PICTURE_TYPES.join(',')} onChange={e=>{
              const file=e.target.files?.[0];
              if(file) void task.run(async()=>edits.patch({photo:await cleanPicture(file,{minSide:256})}));
            }}/>
          </label>
          <Button onClick={()=>setCamera(!camera)}>{camera?'Close camera':'Use webcam'}</Button>
        </div>
        {camera && <CameraPortrait onFrame={photo=>{edits.patch({photo});setCamera(false);}}/>}
        <label className="field">Or describe a new look
          <textarea className="input" maxLength={1500} placeholder={examples[0]} value={prompt} onChange={e=>changed({prompt:e.target.value})}/>
        </label>
        <div className="pg-row">{examples.map(example=><Button key={example} onClick={()=>changed({prompt:example})}>{example}</Button>)}</div>
        <label className="pg-choice"><input type="checkbox" checked={protect} onChange={e=>changed({protect:e.target.checked})}/>Keep the pixels inside the face box unchanged during generation</label>
        {protect && <details><summary>Fit the box around the face</summary>
          {(['x','y','w','h'] as const).map((k,i)=><Slider key={k} label={['Left','Top','Width','Height'][i]!}
            min={i<2 ? 0 : 2} max={100-Math.round(100*region[(['w','h','x','y'] as const)[i]!])}
            value={Math.round(region[k]*100)} step={1} format={v=>v+'%'} onChange={v=>changed({region:{...region,[k]:v/100}})}/>)}
        </details>}
        <label className="field">Image source
          <select className="input" value={remote?'online':'local'} onChange={e=>changed({remote:e.target.value==='online'})}>
            <option value="local">On this computer</option><option value="online">Qwen Image Edit · paid</option>
          </select>
        </label>
        {remote ? service.setup ?? <label className="pg-choice"><input type="checkbox" checked={send} onChange={e=>setSend(e.target.checked)}/>I have permission to send this portrait and prompt to fal. Charges apply.</label> :
          canEdit(source) ? <Slider label="Amount of change" value={strength} min={.1} max={.9} step={.05} format={v=>Math.round(v*100)+'%'} onChange={strength=>changed({strength})}/> :
          <a href="#/settings?stage=image">Set up a local image model to generate variations</a>}
        <Button disabled={!prompt.trim() || (remote ? !service.ready || !send : !canEdit(source))} onClick={generate}>
          {remote?'Generate with Qwen · paid':'Generate locally'}
        </Button>
      </fieldset>
      {photo && <><label className="field">Look name<input className="input" maxLength={80} value={name} onChange={e=>edits.patch({name:e.target.value})}/></label>
        <label className="pg-choice"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>I checked the face. This is the same person and the original permission covers this picture and its animation.</label>
        <div className="pg-row">
          <Button variant="primary" disabled={!approved || !name.trim() || task.busy} onClick={()=>save()}>Save look</Button>
          <Button disabled={!approved || !name.trim() || task.busy} onClick={()=>save(true)}>Download image</Button>
        </div>
      </>}
      {task.busy && <div className="pg-row"><span role="status">{task.progress?.note ?? 'Preparing image…'}</span><Button onClick={task.cancel}>Cancel</Button></div>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
    </div>}
  </Modal>;
}
