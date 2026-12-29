import type {Avatar,Aspect} from '@openheygen/contracts';
import {Button, MenuItem, Popover} from '@openheygen/ui-theme';
import { ChevronDown, Clapperboard, ImagePlus, Plus, Sparkles, UserRound } from 'lucide-react';
import {useState} from 'react';
import {useCollection} from '../../services.tsx';
import {StarterPortrait} from '../avatars/starter-portrait.tsx';
import {availableStarters,type Starter} from '../avatars/starters.ts';
import {go} from '../../router.ts';

interface Props{
 avatars:Avatar[]; avatarId:string; aspect:Aspect|''; localOnly:boolean; busy:boolean;
 onFiles:()=>void; onGallery:()=>void; onAvatar:(id:string)=>void; onAspect:(v:Aspect|'')=>void; onLocal:(v:boolean)=>void;
}
export function ComposerControls({avatars,avatarId,aspect,localOnly,busy,onFiles,onGallery,onAvatar,onAspect,onLocal}:Props){
 const all=useCollection('avatars')??[];
 const [person,choose]=useState<Starter>();
 const current=avatars.find(a=>a.id===avatarId);
 const starters=availableStarters(all).slice(0,5);
 return <>
 <Popover menu label="Add to video" className="hg-pill-btn hg-pill-circle" disabled={busy} trigger={<Plus size={16}/>}>
 {close=><>
 <MenuItem icon={<ImagePlus size={16}/>} onClick={()=>{close();onFiles()}}>Bring in a file or URL</MenuItem>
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
 <MenuItem onClick={()=>{close();go('avatars?new=1')}}>Add a portrait</MenuItem>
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
