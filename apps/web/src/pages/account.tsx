import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useCallback, useEffect, useState } from 'react';
import { go, useRoute } from '../router.ts';
import { useApp } from '../services.tsx';
import { Loading, Page } from './common/ui.tsx';
import { useTask } from './common/use-task.ts';
import { account, auth, board, request, setupHelp, signOut, switchTeam, useTeam, type Account, type Board } from './team/client.ts';
import { BillingPanel, LocalUsage } from './account/billing.tsx';
import './team/team.css';

type Run = (job:()=>Promise<unknown>,message:string)=>void;
interface Invitation { team:string; sender?:string; role:string; expiresAt:string }

function JoinTeam({id,email,run}:{id:string;email:string;run:Run}) {
  const [invite,show] = useState<Invitation>();
  const {run:perform,error,busy} = useTask();
  const check = useCallback(()=>void perform(async({signal})=>{
    const details = await request<Invitation>('invitation',{id},signal);
    if (!signal.aborted) show(details);
  }),[id,perform]);
  useEffect(check,[check]);
  return <section className="pg-panel team-box">
    <h2>Team invitation</h2>
    {busy && <Loading label="Checking your invitation"/>}
    {error && <Notice tone="danger"><div>{error} Sign in with the invited email address or ask for a new link. <Button onClick={check}>Try again</Button></div></Notice>}
    {invite && <>
      <p>{invite.sender || 'A team administrator'} invited you to join <b>{invite.team}</b> as {invite.role}. This invitation expires {new Date(invite.expiresAt).toLocaleString()}.</p>
      <p>Join as {email} only if you know the sender.</p>
      <div className="pg-row">
        <Button variant="primary" onClick={()=>run(async()=>{
          await request('accept',{id}); go('projects?team=1');
        },'Joined the workspace.')}>Accept invitation</Button>
        <Button onClick={()=>run(async()=>{
          await request('reject',{id}); go('account');
        },'Invitation declined.')}>Decline invitation</Button>
      </div>
    </>}
    <a href="#/account">Decide later</a>
  </section>;
}

function Access({run,invited}:{run:Run;invited:boolean}) {
  const [join,setJoin] = useState(false);
  return <form className="pg-panel team-box" onSubmit={e=>{
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(()=>auth(join?'sign-up/email':'sign-in/email',data),join?'Account created.':'Signed in.');
  }}>
    <h2>{join?'Create a private account':'Sign in'}</h2>
    {invited && <p>Use the email address the invitation was issued to.</p>}
    {join && <Field label="Your display name"><input className="input" name="name" required maxLength={80} autoComplete="name"/></Field>}
    <Field label="Email"><input name="email" type="email" autoComplete="email" className="input" required maxLength={254}/></Field>
    <Field label="Password" help="Use at least 12 characters."><input className="input" type="password" name="password"
      minLength={12} maxLength={128} required autoComplete={join?'new-password':'current-password'}/></Field>
    <div className="pg-row"><Button type="submit" variant="primary">{join?'Create account':'Sign in'}</Button>
      <Button variant="quiet" onClick={()=>setJoin(!join)}>{join?'Use an existing account':'Create account'}</Button></div>
  </form>;
}

function Personal({profile,run}:{profile:Account;run:Run}) {
  const {user} = profile;
  return <>
    <section className="pg-panel team-box">
      <h2>{user.name}</h2><p>{user.email}</p>
      <p className="muted">The account belongs to this workspace host. Sign out when you finish on a shared computer. Local Studio copies stay in this browser.</p>
      <div><Button onClick={()=>run(signOut,'Signed out.')}>Sign out</Button></div>
    </section>
    <section className="pg-panel team-box">
      <h2>Workspace</h2>
      <Field label="Current team"><select className="input" value={profile.active ?? ''} onChange={e=>{
        const id = e.target.value;
        run(()=>switchTeam(id || null),'Workspace changed.');
      }}>
        <option value="">Personal workspace</option>
        {profile.teams.map(t=><option key={t.id} value={t.id}>{t.name} · {t.role}</option>)}
      </select></Field>
      {profile.active && <div><a href="#/projects?team=1" className="btn btn-primary">Team projects</a></div>}
      <form className="pg-form" onSubmit={e=>{
        e.preventDefault();
        const form = e.currentTarget;
        const name = new FormData(form).get('name');
        run(async()=>{ await request('create-team',{name}); form.reset(); },'Workspace created.');
      }}>
        <Field label="New team"><input className="input" name="name" maxLength={100} placeholder="For example, Product Studio" required/></Field>
        <Button type="submit">Create team</Button>
      </form>
    </section>
    <section className="pg-panel team-box"><h2>Privacy and security</h2>
      <label className="pg-choice"><input type="checkbox" checked={user.privateEmail} onChange={e=>{
        const privateEmail = e.target.checked;
        run(()=>request('privacy',{privateEmail,notify:user.notify}),'Email visibility saved.');
      }}/>Hide my email from other team members</label>
      <label className="pg-choice"><input type="checkbox" checked={user.notify} onChange={e=>{
        const notify = e.target.checked;
        run(()=>request('privacy',{notify,privateEmail:user.privateEmail}),'Notification preference saved.');
      }}/>Notify me in the workspace about replies, mentions and editing requests</label>
      <div><Button onClick={()=>run(()=>auth('revoke-other-sessions'),'Signed out of other sessions.')}>Sign out other sessions</Button></div>
      <details><summary>Change password</summary><form className="pg-form" onSubmit={e=>{
        e.preventDefault();
        const form = e.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        run(async()=>{await auth('change-password',{...values,revokeOtherSessions:true}); form.reset();},'Password updated. Other sessions ended.');
      }}>
        <Field label="Current password"><input type="password" className="input" name="currentPassword" autoComplete="current-password" required/></Field>
        <Field label="New password" help="Use at least 12 characters."><input type="password" className="input" name="newPassword" autoComplete="new-password" minLength={12} maxLength={128} required/></Field>
        <Button type="submit">Save password</Button>
      </form></details>
      <details><summary>Account history · last 90 days</summary>
        <ol>{profile.history.map((entry,i)=><li key={i}>{new Date(entry.at).toLocaleString()} · {entry.action}</li>)}</ol>
      </details>
    </section>
  </>;
}

function TeamControls({state,run}:{state:Board;run:Run}) {
  const {team,days,projects} = state;
  const admin = team.role==='owner' || team.role==='admin';
  const paused = projects.filter(p=>p.moderation);
  const teamId = team.id;
  return <section className="pg-panel team-box"><h2>{team.name} · workspace controls</h2>
    <p>Comments, alerts and team activity are kept for {days} days. Projects and their media remain available.</p>
    {admin && <>
      <Field label="Keep discussion and activity for"><select value={days} className="input" onChange={e=>{
        const next = Number(e.target.value);
        if (next<days && !confirm('Delete older comments, alerts and activity now? This cannot be undone.')) return;
        run(()=>request('retention',{teamId,days:next}),'Retention policy updated.');
      }}>{[7,30,90,365].map(n=><option key={n} value={n}>{n} days</option>)}</select></Field>
      <details><summary>Activity history</summary><ol>{state.history.map((entry,i)=><li key={i}>
        {new Date(entry.at).toLocaleString()} · {entry.name} · {entry.action}
      </li>)}</ol></details>
    </>}
    {team.role!=='owner' && <div><Button variant="danger" onClick={()=>{
      if (confirm('Leave '+team.name+'? You will need another invitation to return. Local copies will stay on this device.')) {
        run(()=>request('leave',{teamId}),'You left the workspace.');
      }
    }}>Leave team</Button></div>}
    <h3>Moderation and appeals</h3>
    {!paused.length && <p className="muted">No paused projects in your folders.</p>}
    {paused.map(p=><article key={p.id} className="pg-stack">
      <b>{p.title}</b><p>Editing paused · {p.moderation}</p>
      {p.appeal ? <p>Review requested · {p.appeal}</p> : team.role!=='guest' && <form className="pg-form" onSubmit={e=>{
        e.preventDefault();
        const reason = new FormData(e.currentTarget).get('reason');
        run(()=>request('appeal',{teamId,projectId:p.id,reason}),'Appeal submitted to your team administrators.');
      }}>
        <Field label="What should the administrator review?"><textarea name="reason" className="input" required maxLength={1200}/></Field>
        <Button type="submit">Request review</Button>
      </form>}
      {admin && <div className="pg-row"><Button onClick={()=>run(()=>request('moderate',{teamId,projectId:p.id,reason:null}),'Project restored.')}>Restore editing</Button>
        {p.appeal && <Button onClick={()=>{
          const reason = prompt('Why should this project remain paused?');
          if (reason) run(()=>request('moderate',{teamId,projectId:p.id,reason}),'Decision saved.');
        }}>Keep paused</Button>}
      </div>}
    </article>)}
  </section>;
}

export default function AccountPage() {
  const invite = useRoute().query.get('join');
  const team = useTeam();
  const [profile,setProfile] = useState<Account|null>();
  const [state,setState] = useState<Board>();
  const {toast} = useApp();
  const {busy,run:perform,error} = useTask();
  const load = useCallback(async(signal:AbortSignal)=>{
    const signed = await account(signal);
    if (signal.aborted) return;
    setProfile(signed);
    setState(undefined);
    if (signed?.active) {
      const next = await board(signed.active,signal);
      if (!signal.aborted) setState(next);
    }
  },[]);
  const reload = useCallback(()=>void perform(({signal})=>load(signal)),[perform,load]);
  useEffect(reload,[reload]);
  const run:Run = (job,message)=>void perform(async({signal})=>{
    await job();
    if (signal.aborted) return;
    await load(signal);
    if (!signal.aborted) toast(message);
  });
  return <Page title="Account" className="team" intro="Choose who can work with you and manage your privacy in this workspace.">
    {busy && <Loading label="Checking your workspace"/>}
    {error && <Notice tone="danger"><div>{error} <Button onClick={reload}>Try again</Button></div></Notice>}
    {profile===undefined && error && <section className="pg-panel team-box">
      <h2>Open a team workspace</h2>
      {error!==setupHelp && <p>{setupHelp}</p>}
      <p>Your personal projects stay in this browser. To move one, export it from Projects and import it at the team address.</p>
      <div className="pg-row"><a className="btn btn-primary" href="http://127.0.0.1:7421/#/account">Open local workspace</a><a href="#/projects">My projects</a></div>
      <details><summary>Advanced · self-host a workspace</summary>
        <p>In your installed studio folder, run <code>npm run build</code> and then <code>node apps/runner/src/team/server.mjs</code>. Open the printed address.</p>
        <p>For team access, set <code>TEAM_URL</code> to your HTTPS origin, then proxy that host to port 7421 with Host and Origin preserved. Protect the address from untrusted registrations. Back up the private <code>~/.openheygen/teams</code> folder.</p>
      </details>
    </section>}
    {!profile && <LocalUsage/>}
    <fieldset className="pg-set" disabled={busy}>
      {profile===null && <Access run={run} invited={!!invite}/>}
      {profile && <>
        {invite && <JoinTeam key={profile.user.id+invite} id={invite} email={profile.user.email} run={run}/>}
        <Personal profile={profile} run={run}/>
        {state && state.team.id===team?.id && <TeamControls state={state} run={run}/>}
        <BillingPanel teamId={team?.id}/>
      </>}
    </fieldset>
  </Page>;
}
