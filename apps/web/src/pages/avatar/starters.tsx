import {memo,useState} from 'react';
import {Notice} from '@openheygen/ui-theme';
import {hasConsent} from '@openheygen/studio-core';
import {useApp,useCollection} from '../../services.tsx';
import {people,publicPortrait,saveIllustration} from '../avatars/illustration.ts';
import {StarterPortrait} from '../avatars/starter-portrait.tsx';
import {starters,type Starter} from '../avatars/starters.ts';
import {useTask} from '../common/use-task.ts';

const Portrait=memo(({name}:{name:string})=><img alt="" src={publicPortrait(name,0)}/>);
export function Starters({chosen,locked,choose,more}:{chosen?:string;locked:boolean;choose:(id:string)=>void;more:()=>void}){
  const {store}=useApp();
  const task=useTask();
  const avatars=useCollection('avatars');
  const [asking,ask]=useState<Starter>();
  const saved=(person:Starter)=>avatars?.find(avatar=>avatar.starterId===person.id&&hasConsent(avatar))?.id;
  return <aside className="av-starters" aria-label="Presenters">
    <header><b>Presenter</b><button type="button" disabled={locked||task.busy} onClick={more}>Browse all</button></header>
    <div>{starters.slice(0,6).map(person=>{const id=saved(person);return <button type="button" key={person.id} aria-pressed={Boolean(id)&&id===chosen}
      disabled={locked||task.busy} onClick={()=>id?choose(id):ask(person)}><img alt="" src={person.photo} loading="lazy"/><span>{person.name}</span></button>})}
    {people.slice(0,3).map(name=><button type="button" key={name} aria-pressed={name===chosen}
      disabled={locked||task.busy} onClick={()=>void task.run(async({signal})=>{
        const id=await saveIllustration(store,name,signal,true);
        if(!signal.aborted)choose(id);
      })}><Portrait name={name}/><span>{name}</span></button>)}</div>
    {asking&&<StarterPortrait person={asking} close={()=>ask(undefined)} onPick={choose}/>}
    {task.error && <Notice tone="warn">{task.error}</Notice>}
  </aside>;
}
