import {memo} from 'react';
import {Notice} from '@openheygen/ui-theme';
import {useApp} from '../../services.tsx';
import {people,publicPortrait,saveIllustration} from '../avatars/illustration.ts';
import {useTask} from '../common/use-task.ts';

const Portrait=memo(({name}:{name:string})=><img alt="" src={publicPortrait(name,0)}/>);
export function Starters({chosen,locked,choose,more}:{chosen?:string;locked:boolean;choose:(id:string)=>void;more:()=>void}){
  const {store}=useApp();
  const task=useTask();
  return <aside className="av-starters" aria-label="Illustrated presenters">
    <header><b>Presenter</b><button type="button" disabled={locked||task.busy} onClick={more}>Browse all</button></header>
    <div>{people.slice(0,9).map(name=><button type="button" key={name} aria-pressed={name===chosen}
      disabled={locked||task.busy} onClick={()=>void task.run(async({signal})=>{
        const id=await saveIllustration(store,name,signal,true);
        if(!signal.aborted)choose(id);
      })}><Portrait name={name}/><span>{name}</span></button>)}</div>
    {task.error && <Notice tone="warn">{task.error}</Notice>}
  </aside>;
}
