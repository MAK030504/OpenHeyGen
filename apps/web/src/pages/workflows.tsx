import { Button, IconButton, Notice, Slider } from '@openheygen/ui-theme';
import { ArrowDown, ArrowUp, Check, Copy, Download, Plus, Play, Square, Trash2, Workflow } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppPage } from '../modules/frame.tsx';
import { useApp, useAssetState, useProjects } from '../services.tsx';
import { removeUnusedAssets } from './common/projects.ts';
import {
  addStep, createPlan, forgetPlan, problem, readPlan, replaceSteps, savedPlans, sources, starters, tools, writePlan,
  type Kind, type Plan, type Result, type Step,
} from './workflows/plan.ts';
import { reason, runSteps } from './workflows/run.ts';
import { executor } from './workflows/tools.ts';
import './workflows/workflows.css';

const last='ov.last-workflow';
function initialPlan() {
  const first=starters[0]!;
  try {
    const recent=readPlan(sessionStorage.getItem(last)??'') ?? savedPlans().at(-1);
    if(recent) return recent;
  } catch { /* Saving will surface storage errors. */ }
  return createPlan(first.name,first.kinds);
}
function Preview({step,result}:{step:Step; result:Result}) {
  const {url,error}=useAssetState(result.assetId);
  const projects=useProjects();
  const type=tools[step.kind].output;
  if(error || !result.assetId) return <Notice tone="warn">{error==='unavailable'?'Could not read the saved file. Reload and try again.':'The saved file is missing. Run the workflow again to replace it.'}</Notice>;
  if(!url) return <p>Loading the saved file…</p>;
  return <div className="wf-output">
    {type==='video'?<video controls playsInline src={url}/>:type==='audio'?<audio controls src={url}/>:<img className={step.kind==='pixel'?'wf-pixel':''} alt={result.name} src={url}/>}
    <a href={url} download={result.name}><Download size={16}/>Download {type}</a>
    {result.projectId && projects?.some(p=>p.id===result.projectId)?<a href={'#/studio/'+result.projectId}>Edit in Studio</a>:null}
  </div>;
}

export default function Workflows() {
  const app=useApp();
  const [plan,show]=useState(initialPlan);
  const [all,refresh]=useState(savedPlans);
  const [error,fail]=useState('');
  const [busy,working]=useState(false);
  const [kind,choose]=useState<Kind>('title');
  const controller=useRef<AbortController|null>(null);
  const {steps,results}=plan;
  const issues=steps.map((_,i)=>problem(steps,i));
  const completed=steps.filter(s=>results[s.id]?.state==='done').length;
  const active=steps.findIndex(s=>results[s.id]?.state==='working');
  const disabled=!steps.length || issues.some(Boolean) || busy || app.checking;
  useEffect(()=>{
    const changed=()=>refresh(savedPlans());
    addEventListener('storage',changed);
    return ()=>{ controller.current?.abort(); removeEventListener('storage',changed); };
  },[]);
  function open(next:Plan){
    show(next);
    refresh(savedPlans());
    fail('');
    try{ sessionStorage.setItem(last,next.id); }catch{ /* Reopen with Saved workflows. */ }
  }
  function save(next:Plan) {
    const updated=writePlan(next);
    open(updated);
    return updated;
  }
  function change(next:Plan) {
    try{ save(next); }
    catch(e){ show(next); fail(reason(e)); }
  }
  function clean(old:Plan,next?:Plan){
    const ids=Object.values(old.results).flatMap(r=>r.assetId?[r.assetId]:[]);
    if(ids.length && (!next || ids.length>Object.keys(next.results).length)) {
      void removeUnusedAssets(app.store,ids).catch(()=>app.toast('Old results remain in Media.'));
    }
  }
  function edit(updated:Step[],from:number) {
    try{
      const next=save(replaceSteps(plan,updated,from));
      clean(plan,next);
    }catch(e){ show(replaceSteps(plan,updated,from)); fail(reason(e)); }
  }
  async function start(from:number){
    if(controller.current || disabled) return;
    const job=new AbortController();
    controller.current=job;
    working(true);
    try{
      const run=()=>runSteps(plan,from,job.signal,executor(app),next=>{
        const saved=save(next);
        if(next.results[next.steps[from]!.id]?.state==='working') clean(plan,next);
        return saved;
      },show);
      if(navigator.locks) await navigator.locks.request('ov.workflow.active',{ifAvailable:true},lock=>{
        if(!lock) throw Error('Another workflow is running in this browser. Wait for it to finish.');
        return run();
      });
      else await run();
    } catch(e){ fail(reason(e)); }
    finally { controller.current=null; working(false); }
  }
  function remove(){
    if(!confirm('Delete this workflow and unused results? Saved Studio projects will stay.')) return;
    try {
      forgetPlan(plan);
      clean(plan);
      open(savedPlans().at(-1)??createPlan());
    }catch(e){ fail(reason(e)); }
  }
  function select(id:string) {
    try {
      const saved=readPlan(id);
      if(!saved) throw Error('This workflow has been deleted.');
      open(saved);
    } catch(e){ fail(reason(e)); }
  }
  function move(index:number,delta:number){
    const list=[...steps];
    list.splice(index+delta,0,...list.splice(index,1));
    edit(list,Math.min(index,index+delta));
  }
  return <AppPage title="Workflows" className="wf">
    <div className="wf-templates">{starters.map(({name,description,kinds})=>
      <button key={name} disabled={busy} type="button" onClick={()=>change(createPlan(name,kinds))}>
        <Workflow size={20}/><span><strong>{name}</strong><small>{description}</small></span>
      </button>
    )}</div>
    <div className="wf-library">
      <select aria-label="Saved workflows" value={plan.serial?plan.id:''} disabled={busy} onChange={e=>select(e.target.value)}>
        <option value="" disabled>Saved workflows</option>
        {all.map(p=><option key={p.id} value={p.id}>{p.name || 'Untitled'}</option>)}
      </select>
      <Button disabled={busy} onClick={()=>change(createPlan())}><Plus size={16}/>New workflow</Button>
      <Button disabled={busy} onClick={()=>change({...createPlan(plan.name+' copy'),steps})}><Copy size={16}/>Save a copy</Button>
      <IconButton label="Delete workflow" disabled={busy || !plan.serial} onClick={remove}><Trash2 size={17}/></IconButton>
    </div>
    <div className="wf-header">
      <input aria-label="Workflow name" value={plan.name} disabled={busy} maxLength={100} placeholder="Name this workflow" onChange={e=>change({...plan,name:e.target.value})}/>
      <div className="wf-actions">
        {busy ? <Button variant="danger" onClick={()=>controller.current?.abort()}><Square size={15}/>Stop</Button> :
          <><Button onClick={()=>change(plan)}>Save workflow</Button>
          {completed>0 && completed<steps.length ? <Button disabled={disabled} onClick={()=>void start(completed)}>Continue</Button>:null}
          <Button variant="primary" disabled={disabled} onClick={()=>void start(0)}><Play size={15}/>Run workflow</Button></>}
      </div>
      <p role="status">{error?'Unsaved changes':plan.serial?'Saved in this browser':'Template · Edit or save to keep a copy'} · {completed} of {steps.length} complete{active>=0?' · Running step '+(active+1):''}</p>
    </div>
    {error?<Notice tone="danger">{error} <button type="button" onClick={()=>select(plan.id)}>Reopen saved version</button></Notice>:null}
    <p className="wf-note">Steps run on this device. {steps.some(s=>s.kind==='pixel')?'Pixel art may download 36 MB on first use. ':''}{steps.some(s=>s.kind==='speech')?'English speech may download 97 MB on first use. ':''}
      {steps.some(s=>s.kind==='video')?'Keep this tab visible while exporting. ':''}
      {steps.some(s=>s.kind==='image'||s.kind==='edit')?<a href="#/settings?stage=image">Set up local images in AI Sources</a>:null}
    </p>
    <ol className="wf-steps">
      {steps.map((step,index)=>{
        const spec=tools[step.kind], r=results[step.id], range=spec.range;
        const update=(patch:Partial<Step>)=>edit(steps.map(s=>s.id===step.id?{...step,...patch}:s),index);
        return <li key={step.id} data-state={r?.state} aria-label={spec.label+' step '+(index+1)}>
          <div className="wf-heading"><span>{r?.state==='done'?<Check size={16}/>:index+1}</span>
            <h2>{spec.label}</h2>
            <IconButton disabled={busy || !index} label="Move up" onClick={()=>move(index,-1)}><ArrowUp size={17}/></IconButton>
            <IconButton disabled={busy || index===steps.length-1} label="Move down" onClick={()=>move(index,1)}><ArrowDown size={17}/></IconButton>
            <IconButton disabled={busy} label="Duplicate step" onClick={()=>edit([...steps.slice(0,index+1),{...step,id:crypto.randomUUID()},...steps.slice(index+1)],index+1)}><Copy size={16}/></IconButton>
            <IconButton disabled={busy} label="Remove step" onClick={()=>edit(steps.filter(s=>s.id!==step.id),index)}><Trash2 size={16}/></IconButton>
          </div>
          <fieldset disabled={busy}>
            {spec.inputs.map(input=>{
              const options=sources(steps.slice(0,index),input);
              return <label key={input}>{input==='image'?'Picture from':'Sound from'}
                <select value={options.some(s=>s.id===step[input])?step[input]:''} onChange={e=>update({[input]:e.target.value})}>
                  <option value="" disabled>Choose an earlier step</option>
                  {options.map(s=><option key={s.id} value={s.id}>{steps.indexOf(s)+1}. {tools[s.kind].label}</option>)}
                </select>
              </label>;
            })}
            {spec.field?<label className="wf-wide">{spec.field}
              <textarea rows={step.kind==='title'?1:2} value={step.text} maxLength={step.kind==='title'?42:2000} onChange={e=>update({text:e.target.value})}/>
            </label>:null}
            {spec.options?<label>{step.kind==='video'?'Illustrated presenter':(step.kind==='upscale'||step.kind==='pixel-scale')?'Size':'Style'}
              <select value={step.option} onChange={e=>update({option:e.target.value})}>{spec.options.map(value=><option key={value}>{value}</option>)}</select>
            </label>:null}
            {range?<Slider label={range[0]} min={range[1]} max={range[2]} step={range[3]} value={step.amount!} onChange={amount=>update({amount})}/>:null}
          </fieldset>
          {issues[index]?<p role="alert">{issues[index]}</p>:null}
          {r?<div className="wf-result">
            <p role={r.state==='failed'?'alert':'status'}>{r.note}</p>
            {r.state==='working'?<progress aria-label={spec.label+' progress'} max={1} value={r.fraction}/>:null}
            {r.state==='stopped'||r.state==='failed'?<Button disabled={disabled} onClick={()=>void start(index)}>Retry step {index+1}</Button>:null}
            {r.state==='done'?<Preview step={step} result={r}/>:null}
          </div>:null}
        </li>;
      })}
    </ol>
    <div className="wf-add">
      <select aria-label="Step type" value={kind} disabled={busy} onChange={e=>choose(e.target.value as Kind)}>
        {Object.entries(tools).map(([key,t])=><option key={key} value={key}>{t.label}</option>)}
      </select>
      <Button variant="primary" disabled={busy} onClick={()=>edit(addStep(steps,kind),steps.length)}><Plus size={16}/>Add step</Button>
    </div>
  </AppPage>;
}
