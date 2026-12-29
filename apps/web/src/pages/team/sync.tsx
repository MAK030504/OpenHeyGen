import { useEffect, useRef, useState } from 'react';
import { Button } from '@openheygen/ui-theme';
import { useEditor } from '../../editor/context.tsx';
import { go } from '../../router.ts';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { clearLease, draftLease, request, saveLease, type Lease, type SharedProject } from './client.ts';
import { packageDraft } from './drafts.ts';
import './team.css';

export function TeamSync({busy}:{busy:boolean}) {
  const {project,sceneIndex,state} = useEditor();
  const {store} = useApp();
  const [lease,setLease] = useState(()=>draftLease(project.id));
  const [problem,setProblem] = useState('');
  const [waiting,setWaiting] = useState(false);
  const [published,setPublished] = useState(project.updatedAt);
  const task = useTask();
  const scene = useRef(1);
  scene.current=sceneIndex+1;
  useEffect(()=>{
    if (!lease) return;
    const stop = new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function renew(turn:Lease) {
      try {
        const status = await request<SharedProject>('heartbeat',{...turn,scene:scene.current},stop.signal);
        if (!stop.signal.aborted) { setWaiting(!!status.request); setProblem(''); }
      } catch(e) {
        if (!stop.signal.aborted) setProblem(e instanceof Error?e.message:'Check your connection.');
      }
      if (!stop.signal.aborted) timer = setTimeout(()=>void renew(turn),10_000);
    }
    void renew(lease);
    return ()=>{clearTimeout(timer);stop.abort();};
  },[lease]);
  if (!lease) return null;
  const save = async (release:boolean) => task.run(async ({signal})=>{
    await state.flush();
    const snap = state.getSnapshot();
    if (snap.conflict || snap.save!=='saved') throw Error('Resolve the local save problem before sending your changes.');
    const file = await packageDraft(store,snap.project,lease);
    const saved = await request<{revision:number}>('save',{...lease,file},signal);
    const next = {...lease,revision:saved.revision};
    saveLease(next); setLease(next); setPublished(snap.project.updatedAt);
    if (!release) return;
    if (state.getSnapshot().project!==snap.project) throw Error('You made more changes during the upload. Save again before handing over.');
    await request('release',next,signal);
    clearLease(project.id); setLease(undefined); go('projects?team=1');
  });
  const error = task.error || problem;
  return <div className="team-sync" role="region" aria-label="Team editing">
    <span role="status">{task.busy ? 'Updating your shared project…' : waiting ? 'A teammate asked to edit next.' :
      'Team revision ' + lease.revision + (published===project.updatedAt ? ' · Changes stay local until shared' : ' · Local edits to share')}</span>
    {error && <span role="alert">{error}</span>}
    {problem ? <>
      <Button disabled={task.busy} onClick={()=>void task.run(async({signal})=>{
        const claim = await request<{token:string}>('claim',{...lease,recover:true},signal);
        const next = {...lease,token:claim.token}; saveLease(next); setLease(next); setProblem('');
      })}>Recover turn</Button>
      <Button onClick={()=>{ clearLease(project.id); setLease(undefined); }}>Continue locally</Button>
      <a href="#/projects?team=1">Team projects</a>
    </> : <>
      <Button disabled={task.busy || busy} onClick={()=>void save(false)}>Save to team</Button>
      <Button variant="primary" disabled={task.busy || busy} onClick={()=>void save(true)}>{waiting?'Save and hand over':'Save and finish'}</Button>
      {waiting && <Button disabled={task.busy} onClick={()=>void task.run(async({signal})=>{
        await request('decline',lease,signal); setWaiting(false);
      })}>Keep editing</Button>}
    </>}
  </div>;
}
