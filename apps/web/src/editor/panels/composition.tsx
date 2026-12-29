import {FRAME_SIZE} from '@openheygen/contracts';
import {drawFrame,loadFrameFonts,sceneDuration} from '@openheygen/studio-core';
import {Button,Notice} from '@openheygen/ui-theme';
import {useMemo,useRef,useState} from 'react';
import {download,fileName} from '../../pages/common/format.ts';
import {useTask} from '../../pages/common/use-task.ts';
import {useApp} from '../../services.tsx';
import {editText,examples,parseComposition,previewDocument,sourceFragment} from '../composition.ts';
import {useEditor} from '../context.tsx';
import {Fold} from '../controls.tsx';
import './composition.css';

export default function Composition(){
  const {scene,sceneIndex,live,project,state,player}=useEditor();
  const {toast}=useApp();
  const task=useTask();
  const file=useRef<HTMLInputElement>(null);
  const saved=scene.compositions??[];
  const [id,select]=useState(saved[0]?.id??'0');
  const current=saved.find(c=>c.id===id);
  const [name,setName]=useState<string>(current?.name??examples[0].name);
  const [source,setSource]=useState<string>(current?.html??examples[0].html);
  const seconds=sceneDuration(live.scenes[sceneIndex]!);
  const frame=FRAME_SIZE[project.aspect];
  const loaded=useMemo(()=>{
    try{
      const parts=parseComposition(source);
      return {parts,html:previewDocument(parts,project.aspect,seconds)};
    }catch(e){return {problem:(e as Error).message};}
  },[source,project.aspect,seconds]);
  const other=scene.elements.filter(e=>!current||e.compositionId!==current.id);
  const tooMany=!current&&saved.length>=16||other.length+(loaded.parts?.length??0)>1000;
  const choose=(next:string)=>{
    const item=saved.find(c=>c.id===next);
    const template=examples[Number(next)]??examples[0];
    select(item?.id??next);
    setName(item?.name??template.name);
    setSource(item?.html??template.html);
  };
  const getSource=()=>task.run(async()=>{
    const html=sourceFragment(source);
    download(new Blob([html],{type:'text/plain'}),fileName(name+' layers','html'));
  });
  const insert=()=>{
    if(!loaded.parts||tooMany||!name.trim())return;
    if(current&&!confirm('Replace this composition’s linked layers? This replaces changes you made directly on those layers.'))return;
    const compositionId=current?.id??crypto.randomUUID();
    const entry={id:compositionId,name:name.trim(),html:source};
    const layers=loaded.parts.map(p=>({...p,id:crypto.randomUUID(),compositionId}));
    const first=current?scene.elements.findIndex(e=>e.compositionId===current.id):-1;
    const elements=[...other];
    elements.splice(first<0?elements.length:first,0,...layers);
    state.updateScene(scene.id,{elements,compositions:current?saved.map(c=>c.id===current.id?entry:c):[...saved,entry]});
    state.select(scene.id,layers[0]!.id);
    select(compositionId);
    player.pause();
    player.seek(seconds*.5);
    toast(current?'Updated composition':'Added editable layers to this scene');
  };
  const unlink=()=>{
    if(!current||!confirm('Forget the saved HTML? The rendered Studio layers will stay editable.'))return;
    state.updateScene(scene.id,{compositions:saved.filter(c=>c.id!==id),elements:scene.elements.map(e=>{
      if(e.compositionId!==id)return e;
      const {compositionId,...layer}=e;
      return layer;
    })});
    select('');
  };
  const poster=()=>task.run(async({signal})=>{
    if(!loaded.parts)return;
    const canvas=document.createElement('canvas');
    Object.assign(canvas,frame);
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Cannot draw a poster in this browser.');
    await loadFrameFonts(loaded.parts.map(p=>p.type==='text'?p.text:'').join(' '));
    const sample={...live.scenes[sceneIndex]!,background:{kind:'color' as const,color:'#101018'},avatarId:null,elements:loaded.parts};
    drawFrame(ctx,{...project,scenes:[sample],captions:{...project.captions,enabled:false},aiLabel:false},0,seconds/2,new Map());
    const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/png'));
    if(!blob)throw Error('Could not save this picture.');
    signal.throwIfAborted();
    download(blob,fileName(name+' poster','png'));
  });
  const importFile=(input:File)=>task.run(async({signal})=>{
    if(input.size>64000)throw Error('Choose a smaller HTML fragment.');
    const text=await input.text();
    parseComposition(text);
    signal.throwIfAborted();
    select('');
    setSource(text);
    setName(input.name.replace(/\.html?$/i,'').slice(0,80));
  });
  return <div className="ed-stack ed-composition">
    <label className="field">Starting point
      <select className="input" value={current?.id??(id==='0'||id==='1'?id:'')} onChange={e=>choose(e.target.value)}>
        <option value="" disabled>Choose a layout</option>
        {examples.map((p,i)=><option value={i} key={i}>New · {p.name}</option>)}
        {saved.map(c=><option value={c.id} key={c.id}>Saved · {c.name}</option>)}
      </select>
    </label>
    <label className="field">Composition name<input className="input" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
    {loaded.parts?<>
      <iframe title="Isolated composition preview" sandbox="" referrerPolicy="no-referrer"
        srcDoc={loaded.html} style={{aspectRatio:frame.width/frame.height}}/>
      <p className="small muted">Looping layout preview · {seconds.toFixed(1)}s. Studio fits text to its box when rendering.</p>
      {loaded.parts.map((p,i)=>p.type==='text'&&<label className="field" key={i}>Layer {i+1} text
        <input className="input" data-doc maxLength={600} defaultValue={p.text} key={p.text}
          onBlur={e=>{const text=e.target.value.trim();if(text&&text!==p.text)setSource(editText(source,i,text));else e.target.value=p.text;}}/>
      </label>)}
      <Button variant="primary" disabled={!name.trim()||tooMany} onClick={insert}>{current?'Update composition':'Add to scene'}</Button>
      {tooMany&&<Notice tone="warn">This scene is full. Use another scene or remove older layers first.</Notice>}
      <div className="ed-row">
        <Button disabled={task.busy} onClick={poster}>Save poster</Button>
        <Button onClick={()=>download(new Blob([loaded.html],{type:'text/html'}),fileName(name,'html'))}>Save animation</Button>
      </div>
    </>:<Notice tone="warn">{loaded.problem}</Notice>}
    <Fold title="Edit HTML">
      <label className="field">Composition markup<textarea className="input" data-doc rows={12} maxLength={16000}
        value={source} onChange={e=>setSource(e.target.value)}/></label>
      <input type="file" hidden accept=".html,.htm,text/html" ref={file} onChange={e=>{
        const next=e.target.files?.[0];if(next)void importFile(next);e.target.value='';
      }}/>
      <div className="ed-row">
        <Button disabled={task.busy} onClick={()=>file.current?.click()}>Import HTML</Button>
        <Button disabled={!loaded.parts} onClick={getSource}>Save source</Button>
      </div>
      <details>
        <summary>Supported HTML</summary>
        <p>Import a fragment with up to 24 separate h1, h2, p, span or div tags. Empty divs create shapes. Scripts, links, remote files and nested tags are unsupported.</p>
        <p>Use percentages for left, top, width and height. Choose six-digit hex values for color and background-color, font-size in pixels, font-weight 400, 600 or 800, text-align, opacity and border-radius 50% for circles.</p>
        <p>Use data-start and data-end percentages for timing. Try data-motion="move right 20%" or "fade in". Save source for editing. Save animation creates a standalone HTML player.</p>
      </details>
      {current&&<Button onClick={unlink}>Unlink layers</Button>}
    </Fold>
    {task.error&&<Notice tone="danger">{task.error}</Notice>}
  </div>;
}
