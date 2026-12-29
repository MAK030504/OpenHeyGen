import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useCallback, useEffect, useState } from 'react';
import { go, useRoute } from '../../router.ts';
import { useApp, useProjects } from '../../services.tsx';
import { Loading, Page } from '../common/ui.tsx';
import { messageOf, useTask } from '../common/use-task.ts';
import { account, board, request, switchTeam, teamLease, type Account, type Board, type SharedProject } from './client.ts';
import { checkout, packageDraft } from './drafts.ts';
import { Members, type Action } from './members.tsx';
import { ReviewPanel } from './review.tsx';
import './team.css';

export default function Workspace() {
  const [profile,identify] = useState<Account|null>();
  const [state,show] = useState<Board>();
  const [review,inspect] = useState('');
  const [problem,fail] = useState('');
  const [refresh,reload] = useState(0);
  const task = useTask();
  const {toast,store} = useApp();
  const projects = useProjects();
  const query = useRoute().query;
  const selected = query.get('project');
  const reset = useCallback(()=>reload(n=>n+1),[]);
  useEffect(()=>{
    const controller = new AbortController();
    const {signal} = controller;
    let timer:ReturnType<typeof setTimeout>;
    async function monitor() {
      try {
        const info = await account(signal);
        const next = info?.active ? await board(info.active,signal) : undefined;
        if (signal.aborted) return;
        identify(info);show(next);fail('');
        if (next) timer=setTimeout(()=>void monitor(),7000);
      } catch(e) {
        if (signal.aborted) return;
        show(undefined);fail(messageOf(e));
      }
    }
    void monitor();
    return ()=>{ controller.abort(); clearTimeout(timer); };
  },[refresh]);

  const teamId=state?.team.id;
  const admin = state?.team.role==='owner'||state?.team.role==='admin';
  const editable = state?.team.role!=='guest';
  const act:Action = (action,data,message)=>void task.run(async({signal})=>{
    await request(action,{...data,teamId},signal);
    if (!signal.aborted) { toast(message);reset(); }
  });
  function edit(project:SharedProject) {
    if (!state || !teamId) return;
    void task.run(async({signal})=>{
      const saved = await checkout(store,state.me,teamId,project.id,project.revision,signal);
      if (saved.unconfirmed.length) toast('Confirm the imported portrait permissions in Avatars before using them.');
      if (!signal.aborted) go('studio/'+saved.project.id);
    });
  }
  function turns(project:SharedProject) {
    if (!editable || project.moderation || !state || !teamId) return;
    const lease=teamLease(teamId,project.id,state.me);
    const resume=lease && projects?.some(p=>p.id===lease.local) && lease.revision===project.revision;
    const waiting=project.request===state.me;
    if (project.editor===state.me) return resume && <a className="btn" href={'#/studio/'+encodeURIComponent(lease.local)}>Resume editing</a>;
    if (waiting && project.editor) return <Button onClick={()=>act('withdraw-request',{projectId:project.id},'Request withdrawn.')}>Withdraw request</Button>;
    if (project.request && !waiting) return <span>{project.editor?'Editor has a request':'Another editor’s turn is reserved.'}</span>;
    if (project.editor) return <Button onClick={()=>act('request',{projectId:project.id},'Editing request sent.')}>Request to edit</Button>;
    return <>
      {waiting && <span>Your turn is ready. Open the project to claim it.</span>}
      <Button onClick={()=>edit(project)}>Edit in Studio</Button>
      {resume && <a className="btn" href={'#/studio/'+encodeURIComponent(lease.local)}>Recover local edits</a>}
      {waiting && <Button onClick={()=>act('withdraw-request',{projectId:project.id},'Turn released.')}>Pass turn</Button>}
    </>;
  }
  const viewed = state?.projects.find(p=>p.id===review);
  return <Page title="Team projects" className="team" back={{href:'#/projects',label:'Personal projects'}}
    intro="Share a draft, take turns editing in Studio and discuss individual scenes.">
    {problem && <Notice tone="danger"><div>{problem} <Button onClick={reset}>Retry</Button> <a href="#/account">Account and setup</a></div></Notice>}
    {profile===undefined && !problem && <Loading label="Opening workspace"/>}
    {(profile===null || (profile && !profile.teams.length)) && <div>
      <a className="btn btn-primary" href="#/account">{profile?'Create a workspace':'Sign in or create a workspace'}</a>
    </div>}
    {profile && profile.teams.length>0 && <div className="pg-row">
      <Field label="Workspace"><select className="input" disabled={task.busy} value={state?.team.id ?? ''} onChange={e=>{
        const id=e.target.value;
        void task.run(async()=>{ await switchTeam(id); show(undefined);inspect('');reset(); });
      }}>
        <option disabled value="">Select a team</option>{profile.teams.map(t=><option key={t.id} value={t.id}>{t.name} · {t.role}</option>)}
      </select></Field>
      <a href="#/account">Account and team settings</a>
    </div>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    {task.busy && <div className="pg-row"><Loading label="Updating team"/><Button onClick={()=>{task.cancel();reset();}}>Stop</Button></div>}
    {state && <fieldset key={teamId} className="pg-set" disabled={task.busy}>
      {state.notices.length>0 && <details className="pg-panel team-box">
        <summary>Notifications · {state.notices.filter(n=>!n.seen).length} unread</summary>
        <ul>{state.notices.map(n=><li key={n.id} className="pg-row">
          <span className={n.seen?'':'team-alert'}>{n.message} · {new Date(n.at).toLocaleString()}</span>
          <Button onClick={()=>inspect(n.project)}>View discussion</Button>
        </li>)}</ul>
        <Button onClick={()=>act('read',{},'Alerts marked read.')}>Mark all read</Button>
      </details>}
      {viewed && <ReviewPanel key={viewed.id} state={state} project={viewed} close={()=>inspect('')}/>}
      <section className="pg-panel team-box">
        <h2>{state.team.name}</h2>
        {editable && state.folders.length>0 && (projects?.length ? <form className="pg-form" onSubmit={e=>{
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          const project=projects.find(p=>p.id===values.get('project'));
          if (!project) return;
          void task.run(async({signal})=>{
            const file = await packageDraft(store,project);
            await request('create',{teamId,folder:values.get('folder'),file},signal);
            if (!signal.aborted) { toast('Shared a separate project with the team.');reset(); }
          });
        }}>
          <Field label="Personal draft"><select className="input" name="project" defaultValue={selected ?? ''}>
            {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
          </select></Field>
          <Field label="Shared folder"><select name="folder" className="input">
            {state.folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
          </select></Field>
          <p className="muted">Editors can keep a local copy of the script and media. Guests see scripts and scene previews. Personal notes stay private. Share only with permission.</p>
          <Button type="submit" variant="primary">Share a team copy</Button>
        </form> : <a href="#/projects">Create or import a personal draft</a>)}
        <p className="muted">Choose Review to read the script together. Editors save changes to the team explicitly. If someone disconnects, their turn expires after 45 seconds.</p>
        {!state.folders.length && <p>Ask a team administrator to give you access to a folder.</p>}
        {state.folders.map(folder=><div key={folder.id}>
          <h3>{folder.name}</h3>
          {!state.projects.some(p=>p.folder===folder.id) && <p className="muted">No shared drafts in this folder.</p>}
          <ul>{state.projects.filter(p=>p.folder===folder.id).map(p=>
            <li key={p.id} className="pg-stack">
              <div className="pg-row"><b>{p.title}</b><span>Revision {p.revision} · {new Date(p.updated).toLocaleString()}</span>
                <Button onClick={()=>inspect(p.id)}>Review</Button>
                {turns(p)}
                {admin && !p.moderation && <Button variant="quiet" onClick={()=>{
                  const reason=prompt('Why should editing pause? The team will see this reason.');
                  if (reason) act('moderate',{projectId:p.id,reason},'Editing paused. Review appeals under Account.');
                }}>Pause edits</Button>}
              </div>
              {p.moderation && <p>{p.moderation} <a href="#/account">Moderation and appeals</a></p>}
              {p.editor && <p>{state.members.find(m=>m.userId===p.editor)?.name} is editing scene {p.scene}. {p.editor===state.me && 'Return to your open Studio tab to save your changes.'}</p>}
              {admin && <details><summary>Advanced · manage shared project</summary>
                <p>Project ID <code>{p.id}</code></p>
                {!p.editor && !p.request && <Button variant="danger" onClick={()=>{
                  if (confirm('Permanently delete “'+p.title+'” and its discussion for the whole team? Personal copies will remain.')) {
                    act('delete',{projectId:p.id,revision:p.revision},'Team copy deleted.');
                  }
                }}>Delete team copy</Button>}
              </details>}
            </li>)}</ul>
        </div>)}
      </section>
      <Members state={state} act={act}/>
    </fieldset>}
  </Page>;
}
