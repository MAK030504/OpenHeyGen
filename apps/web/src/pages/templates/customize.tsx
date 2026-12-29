import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useMemo, useState } from 'react';
import { get, set, del } from 'idb-keyval';
import useUndo from 'use-undo';
import { useApp, useCollection, useProjects } from '../../services.tsx';
import { AvatarSelect } from '../common/avatar-select.tsx';
import { download, fileName } from '../common/format.ts';
import { cleanPicture } from '../common/photo.ts';
import { openNew } from '../common/projects.ts';
import { SceneThumb } from '../common/scene-thumb.tsx';
import { messageOf, useTask } from '../common/use-task.ts';
import { exportProject } from '../projects/project-file.ts';
import { VoiceDialog } from '../voices/dialog.tsx';
import { blank, fill, fields, fieldErrors, makeCopy, restoreChoices, revision, saveRevision, validateTemplate, type Edition, type Inputs } from './variables.ts';

export function Customize({source, editions, choose, remove, builtInId}:{
  source:Edition; builtInId?:string; editions?:Edition[]; choose:(p:Edition)=>void; remove?:(p:Edition)=>Promise<void>;
}) {
  const {store,toast}=useApp();
  const key='template-choices:'+(builtInId?'gallery:'+builtInId:source.id);
  const projects=useProjects();
  const assets=useCollection('assets')?.filter(a=>a.kind==='image') ?? [];
  const task=useTask();
  const [{present:input},history]=useUndo<Inputs>(blank);
  const patch=(next:Partial<Inputs>)=>history.set({...input,...next});
  const [voices,show]=useState(false);
  const [replacement,replace]=useState('');
  const [mediaError,report]=useState('');
  const slots=useMemo(()=>{
    try { return {list:fields(source)}; }
    catch(error){ return {list:[],error:messageOf(error)}; }
  },[source]);
  const invalid=fieldErrors(slots.list,input);
  const preview=useMemo(()=>fill(source,input),[source,input]);
  useEffect(()=>{
    let current=true;
    void validateTemplate(store,preview,false).then(()=>{if(current)report('');},error=>{if(current)report(messageOf(error));});
    return ()=>{current=false;};
  },[store,preview]);
  const apply=(saveFile=false)=>task.run(async({signal})=>{
    const project=makeCopy(source,input);
    await validateTemplate(store,project);
    signal.throwIfAborted();
    if (!saveFile) return openNew(store,project);
    const file=await exportProject(store,project);
    signal.throwIfAborted();
    download(file,fileName(source.title,'json'));
  });
  const next=()=>task.run(async()=>{
    const project=await store.projects.get(replacement);
    if (!project || project.trashedAt || project.template) throw Error('Choose an active project.');
    const result=await saveRevision(store,project,source);
    toast('Saved a new template version.');
    choose(result);
  });
  function image(key:string,label:string) {
    const set=(id:string)=>patch({pictures:{...input.pictures,[key]:id}});
    return <div className="tp-image" key={key}>
      <label>{label}<select className="input" value={input.pictures[key]??''} onChange={e=>set(e.target.value)}>
        <option value="">Keep original</option>
        {assets.map(asset=><option key={asset.id} value={asset.id}>{asset.name}</option>)}
      </select></label>
      <label className="btn pg-file">Upload picture<input type="file" aria-label={'Upload '+label} className="sr-only"
        accept="image/png,image/jpeg,image/webp" onChange={e=>{
          const file=e.target.files?.[0]; e.target.value='';
          if (file) void task.run(async({signal})=>{
            const blob=await cleanPicture(file);
            signal.throwIfAborted();
            const asset=await store.addAsset({name:file.name,kind:'image',blob});
            signal.throwIfAborted();
            set(asset.id);
          });
        }}/></label>
    </div>;
  }
  return <fieldset className="tp-edit" disabled={task.busy}>
    {editions && <div className="pg-row">
      <label>Version <select className="input" value={source.id} onChange={e=>{
        const found=editions.find(p=>p.id===e.target.value);
        if (found) choose(found);
      }}>
        {editions.map(p=><option key={p.id} value={p.id}>{revision(p)} · {new Date(p.createdAt).toLocaleString()}</option>)}
      </select></label>
      {remove && <Button onClick={()=>void task.run(()=>remove(source))}>Delete this version</Button>}
    </div>}
    <p>Fill the fields to preview a separate copy. You can finish editing the copy in Studio.</p>
    <div className="tp-fields">
      {slots.list.map(slot=>{
        const value=input.values[slot.key]??'';
        const change=(text:string)=>patch({values:{...input.values,[slot.key]:text}});
        const props={className:'input',required:true,value,'aria-invalid':!!value&&invalid.includes(slot)};
        return <label key={slot.key}>{slot.label}
          {slot.kind==='script'?<textarea {...props} rows={3} maxLength={4000} onChange={e=>change(e.target.value)}/>:
            <input {...props} type={slot.kind} step={slot.kind==='number'?'any':undefined} maxLength={400} onChange={e=>change(e.target.value)}/>}
        </label>;
      })}
    </div>
    <div className="pg-row">
      <AvatarSelect value={input.avatar??''} onChange={avatar=>patch({avatar})}/>
      {source.scenes.some(s=>s.avatarId) && <Button onClick={()=>patch({avatar:input.avatar===''?undefined:''})}>
        {input.avatar===''?'Restore presenters':'Remove presenters'}</Button>}
      <Button onClick={()=>show(true)}>{input.voice?.name??'Choose one voice for all scenes'}</Button>
      {input.voice && <Button onClick={()=>patch({voice:undefined})}>Restore voices</Button>}
      {voices && <VoiceDialog open value={input.voice??null} onClose={()=>show(false)} onPick={voice=>{patch({voice});show(false);}}/>}
    </div>
    {source.music && <label><input type="checkbox" checked={!!input.removeMusic} onChange={e=>patch({removeMusic:e.target.checked})}/> Remove music</label>}
    {source.scenes.some(s=>s.audioAssetId) && <label><input type="checkbox" checked={!!input.removeAudio} onChange={e=>patch({removeAudio:e.target.checked})}/>
      Remove all recordings. Changing the script or voice also clears the affected recording.</label>}
    <div className="pg-row">
      <Button onClick={()=>void task.run(async()=>{await set(key,input);toast('Choices saved for this version in this browser.');})}>Save choices</Button>
      <Button onClick={()=>void task.run(async()=>history.set(restoreChoices(await get(key))))}>Load choices</Button>
      <Button onClick={()=>void task.run(async()=>{await del(key);toast('Saved choices removed.');})}>Forget saved choices</Button>
    </div>
    <ol className="pg-scenes">{preview.scenes.map((scene,i)=><li key={scene.id}>
      <div className="pg-thumb"><SceneThumb project={preview} scene={i}/></div>
      <div className="tp-scene"><p>{scene.script}</p>
        <details><summary>Change pictures in scene {i+1}</summary>
          {image('background:'+i,'Scene '+(i+1)+' background')}
          {scene.elements.map((el,j)=>el.type==='image'?image('image:'+i+':'+j,el.name+(el.clipAssetId?' (replaces clip)':'')):null)}
        </details>
      </div>
    </li>)}</ol>
    {invalid.length>0 && <p role="status">Complete {invalid.map(s=>s.label).join(', ')} to use this template.</p>}
    {(task.error||slots.error||mediaError) && <Notice tone="danger">{task.error||slots.error||mediaError}</Notice>}
    <div className="pg-row">
      <Button disabled={!history.canUndo} onClick={history.undo}>Undo</Button>
      <Button disabled={!history.canRedo} onClick={history.redo}>Redo</Button>
      <Button disabled={!!(invalid.length||slots.error||mediaError)} onClick={()=>void apply(true)}>Download Studio file</Button>
      <Button variant="primary" disabled={!!(invalid.length||slots.error||mediaError)} onClick={()=>void apply()}>Use template</Button>
    </div>
    {editions && <details><summary>Save a new version from a project</summary>
      <p>Choose an edited project. Older versions stay available. Add fields by writing [name], [number:total], [date:opening] or [script:intro] in the project.</p>
      <div className="pg-row"><select className="input" aria-label="Project for new version" value={replacement} onChange={e=>replace(e.target.value)}>
        <option value="">Choose a project</option>
        {projects?.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
      </select><Button disabled={!replacement} onClick={()=>void next()}>Save new version</Button></div>
    </details>}
  </fieldset>;
}
