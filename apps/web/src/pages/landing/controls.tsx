import type {Avatar,Aspect} from '@openheygen/contracts';
import {Button, MenuItem, Modal, Notice, Popover} from '@openheygen/ui-theme';
import { ChevronDown, Clapperboard, ImagePlus, Plus, Sparkles, UserRound } from 'lucide-react';
import {useState} from 'react';
import {createPortal} from 'react-dom';
import {useApp,useCollection} from '../../services.tsx';
import {ConsentFields, consentFrom,NO_CONSENT} from '../avatars/consent.tsx';
import {availableStarters,starterPhoto,type Starter} from '../avatars/starters.ts';
import {useTask} from '../common/use-task.ts';
import {go} from '../../router.ts';

function StarterPortrait({person,onPick,close}:{person:Starter;onPick:(id:string)=>void;close:()=>void}){
 const [draft,edit]=useState(NO_CONSENT);
 const {store}=useApp(), task=useTask();
 const consent=consentFrom(draft);
 const save=()=>task.run(async({signal})=>{
   if(!consent||consent.basis!=='synthetic')return;
   const blob=await starterPhoto(person,signal);
   signal.throwIfAborted();
   const asset=await store.addAsset({kind:'image',name:person.name,blob});
   const id=crypto.randomUUID();
   try{
    signal.throwIfAborted();
    await store.avatars.put({id,starterId:person.id,photoAssetId:asset.id,name:person.name,consent,createdAt:Date.now()});
   }catch(error){await store.assets.remove(asset.id);throw error}
   onPick(id);close();
 });
 return createPortal(<Modal title={'Use '+person.name+' as your presenter'} open onClose={()=>{if(!task.busy)close()}}>
 <div className="hg-starter"><img src={person.photo} alt={person.name}/>
 <p>This sample portrait shows a fictional presenter. Confirm permission before saving it in your avatar library.</p>
 <ConsentFields value={draft} onChange={edit} only="synthetic"/>
 {task.error&&<Notice tone="danger">{task.error}</Notice>}
 <Button variant="primary" disabled={!consent||task.busy} onClick={()=>void save()}>Save and use avatar</Button>
 </div></Modal>,document.body);
}

interface Props{
 avatars:Avatar[]; avatarId:string; aspect:Aspect|''; localOnly:boolean; busy:boolean;
 onFiles:()=>void; onGallery:()=>void; onAvatar:(id:string)=>void; onAspect:(v:Aspect|'')=>void; onLocal:(v:boolean)=>void;
}
export function ComposerControls({avatars,avatarId,aspect,localOnly,busy,onFiles,onGallery,onAvatar,onAspect,onLocal}:Props){
 const all=useCollection('avatars')??[];
 const [person,choose]=useState<Starter>();
 const current=avatars.find(a=>a.id===avatarId);
 const starters=availableStarters(all);
 return <>
 <Popover menu label="Add to video" className="hg-pill-btn hg-pill-circle" disabled={busy} trigger={<Plus size={16}/>}>
 {close=><>
 <MenuItem icon={<ImagePlus size={16}/>} onClick={()=>{close();onFiles()}}>Attach file or link</MenuItem>
 <MenuItem onClick={()=>{close();go('templates')}}>Use a template</MenuItem>
 <MenuItem onClick={()=>{close();go('tool/audio-to-video-converter')}}>Add narration</MenuItem>
 </>}
 </Popover>
 <Popover menu label={'Avatar: '+(current?.name??'choose later')} className="hg-pill-select" width={284} trigger={<><UserRound size={15}/><span>{current?.name??'Avatar'}</span><ChevronDown size={13}/></>}>
 {close=><>
 <MenuItem checked={!current} onClick={()=>{onAvatar('');close()}}>Choose later</MenuItem>
 <MenuItem onClick={()=>{close();onGallery()}}>Browse public avatars</MenuItem>
 {starters.length>0&&<><hr/>{starters.map(s=><MenuItem key={s.id} icon={<img src={s.photo} alt=""/>} onClick={()=>{close();choose(s)}}>{s.name}</MenuItem>)}</>}
 <hr/>
 {avatars.map(a=><MenuItem key={a.id} checked={current?.id===a.id} onClick={()=>{onAvatar(a.id);close()}}>{a.name}</MenuItem>)}
 <MenuItem onClick={()=>{close();go('avatars?new=1')}}>Create an avatar</MenuItem>
 </>}
 </Popover>
 {person&&<StarterPortrait person={person} onPick={onAvatar} close={()=>choose(undefined)}/>}
 <Popover menu label={'Aspect ratio: '+(aspect||'Auto')} className="hg-pill-select" width={256} trigger={<><Clapperboard size={15}/><span>{aspect||'Auto'}</span><ChevronDown size={13}/></>}>
 {close=>([['','Auto'],['9:16','Portrait'],['16:9','Landscape'],['1:1','Square']] as const).map(([ratio,description])=><MenuItem key={ratio} checked={aspect===ratio} onClick={()=>{onAspect(ratio);close()}}>{ratio?ratio+' · '+description:description}</MenuItem>)}
 </Popover>
 <Popover menu label={'Script mode: '+(localOnly?'My words':'Auto')} className="hg-pill-select" width={274} trigger={<><Sparkles size={15}/><span>{localOnly?'My words':'Auto'}</span><ChevronDown size={13}/></>}>
 {close=><>
 <MenuItem checked={!localOnly} onClick={()=>{onLocal(false);close()}}>Auto</MenuItem>
 <MenuItem checked={localOnly} onClick={()=>{onLocal(true);close()}}>My words</MenuItem>
 <MenuItem onClick={()=>{close();go('settings?stage=script')}}>Connect a script writer</MenuItem>
 </>}
 </Popover></>;
}
