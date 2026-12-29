import {checkPermission,hasConsent} from '@openheygen/studio-core';
import {Button,Notice,Slider} from '@openheygen/ui-theme';
import {useEffect,useState} from 'react';
import {findSubject,renderSubject} from '../../lib/subject/subject.ts';
import {useUrl} from '../../modules/common/files.tsx';
import {useApp,useAssetUrl} from '../../services.tsx';
import {download} from '../../pages/common/format.ts';
import {useTask} from '../../pages/common/use-task.ts';
import {saveLook} from '../../pages/avatars/appearance.ts';
import {useEditor} from '../context.tsx';

interface Target {name:string;id:string;kind:'picture'|'avatar'|'background';layer?:string;avatar?:string}
export function LocalCutout(){
  const {scene,avatars,element}=useEditor();
  const avatar=avatars.find(a=>a.id===scene.avatarId);
  const sources:Target[]=[];
  for(const e of scene.elements)if(e.type==='image'&&!e.clipAssetId)
    sources.push({kind:'picture',id:e.assetId,name:e.name,layer:e.id});
  if(avatar)sources.push({kind:'avatar',name:avatar.name,id:avatar.photoAssetId,avatar:avatar.id});
  if(scene.background.kind==='image')sources.push({kind:'background',name:'Background',id:scene.background.assetId});
  const [specific,choose]=useState('');
  const key=(t:Target)=>t.layer??t.kind;
  const selected=sources.find(s=>key(s)===specific)??sources.find(s=>s.layer&&s.layer===element?.id)
    ??sources.find(s=>s.kind==='avatar')??sources[0];
  if(!selected)return <p>Add a picture or a presenter to this scene first. Choose a still image for background removal.</p>;
  return <>
    <label className="field">Picture to cut out
      <select className="input" value={key(selected)} onChange={e=>choose(e.target.value)}>
        {sources.map(s=><option key={key(s)} value={key(s)}>{s.name}</option>)}
      </select>
    </label>
    <Subject key={scene.id+key(selected)+selected.id} source={selected}/>
  </>;
}

function Subject({source}:{source:Target}){
  const {state,scene}=useEditor(),{store,toast}=useApp();
  const task=useTask();
  const original=useAssetUrl(source.id);
  const [data,setData]=useState<{photo:Blob;mask:Uint8ClampedArray}>();
  const [trim,adjust]=useState(0),[matte,showMask]=useState(false);
  const [status,progress]=useState(''),[preview,display]=useState<Blob>();
  const [issue,fail]=useState('');
  const result=useUrl(preview);
  useEffect(()=>{
    if(!data)return;
    let live=true;
    fail('');
    const timer=setTimeout(()=>void renderSubject(data.photo,data.mask,trim,matte,true)
      .then(image=>{if(live)display(image);})
      .catch(error=>{if(live)fail(error.message);}),75);
    return ()=>{live=false;clearTimeout(timer);};
  },[data,trim,matte]);
  const consent=async()=>{
    if(!source.avatar)return;
    const avatar=await store.avatars.get(source.avatar);
    if(!avatar||!hasConsent(avatar)||avatar.photoAssetId!==source.id)
      throw Error('Review the presenter and permission in Avatars before continuing.');
    await checkPermission(store,avatar,'derive');
    return avatar;
  };
  const run=()=>task.run(async({signal})=>{
    progress('Checking your picture…');
    await consent();
    const asset=await store.assets.get(source.id);
    if(asset?.kind!=='image')throw Error('The picture is missing. Choose another image.');
    const mask=await findSubject(asset.blob,{signal,progress});
    signal.throwIfAborted();
    setData({photo:asset.blob,mask});
  });
  const save=(kind:'apply'|'picture'|'mask')=>task.run(async({signal})=>{
    if(!data)return;
    progress('Preparing PNG…');
    const avatar=await consent();
    const blob=await renderSubject(data.photo,data.mask,trim,kind==='mask');
    signal.throwIfAborted();
    if(kind!=='apply')return download(blob,kind==='picture'?'cutout.png':'mask.png');
    if(avatar){
      const copy=await saveLook(store,avatar,avatar.name.slice(0,70)+' · Cutout',blob);
      signal.throwIfAborted();
      if(state.getSnapshot().project.scenes.find(s=>s.id===scene.id)?.avatarId!==avatar.id)
        throw Error('The presenter changed. Your cutout is saved in Avatars.');
      state.updateScene(scene.id,{avatarId:copy.id});
    }else{
      const asset=await store.addAsset({kind:'image',name:source.name+' cutout',blob});
      signal.throwIfAborted();
      if(source.layer)state.updateElement(scene.id,source.layer,{assetId:asset.id});
      else state.updateScene(scene.id,{background:{kind:'image',assetId:asset.id}});
    }
    toast('Cutout applied. Undo restores the original.');
  });
  return <>
    {(original||result)&&<img src={result||original||undefined} alt={result?matte?'Mask preview':'Transparent cutout':'Original picture'}
      style={{width:'100%',height:184,objectFit:'contain',background:'repeating-conic-gradient(#ccc 0 25%,#eee 0 50%) 50% / 20px 20px',borderRadius:12}}/>}
    {!data?<p className="small muted">Remove the background on this device. Your picture stays here. The first use may download 4.6 MB.</p>:<>
      <label className="ed-switchrow">Show mask<input type="checkbox" checked={matte} onChange={e=>showMask(e.target.checked)}/></label>
      <Slider label="Refine edge" min={-40} max={40} step={1} value={trim} onChange={adjust} format={n=>String(n)}/>
      <p className="small muted">Move left to keep more detail or right to tighten the edge. The original stays in Media.</p>
    </>}
    {task.busy?<><p role="status">{status}</p><Button onClick={task.cancel}>Cancel</Button></>:data?<>
      <Button variant="primary" disabled={!result||!!issue} onClick={()=>void save('apply')}>Apply cutout</Button>
      <div className="ed-row" style={{flexWrap:'wrap'}}>
        <Button onClick={()=>void save('picture')}>Save PNG</Button>
        <Button onClick={()=>void save('mask')}>Save mask</Button>
      </div>
      <Button onClick={()=>{setData(undefined);display(undefined);adjust(0);showMask(false);}}>Discard cutout</Button>
    </>:<Button variant="primary" disabled={!original} onClick={run}>Remove background here</Button>}
    {(issue||task.error)&&<Notice tone="danger">{issue||task.error}</Notice>}
    <details><summary>Advanced · About the model</summary><p className="small">U²-Net (Apache-2.0) predicts a 320 × 320 foreground mask. The mask is applied to the original image. Use a picture up to 6 megapixels and 4,096 pixels per side. Fine details and hair may need extra work.</p></details>
  </>;
}
