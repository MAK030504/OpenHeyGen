import type { BrandKit } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { board, savePolicy, sharedAvatarId, type Team, type SharedProject } from '../team/client.ts';
import { approval, brandRights, settings, sharedStyle, updateWorkspace, type BrandRule } from './policy.ts';

export function BrandDefaults({team,kits}:{team:Team|null;kits:BrandKit[]}) {
  const [value,set] = useState(()=>localStorage.getItem('ov.brand.default') ?? '');
  if (team) return <TeamDefaults key={team.id} team={team} kits={kits}/>;
  return <details className="by-rules"><summary>Default kit for new videos</summary>
    <label>Use this kit unless I choose another
      <select className="input" value={value} onChange={e=>{
        const id=e.target.value;
        if (id) localStorage.setItem('ov.brand.default',id); else localStorage.removeItem('ov.brand.default');
        set(id);
      }}>
        <option value="">No default</option>
        {kits.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}
      </select>
    </label>
    <a href="#/account">Manage team access</a>
  </details>;
}

function TeamDefaults({team,kits}:{team:Team;kits:BrandKit[]}) {
  const task = useTask();
  const {store} = useApp();
  const avatars = useCollection('avatars') ?? [];
  const initial = settings(team);
  const [scope,selectScope] = useState('');
  const [rule,setRule] = useState(initial.workspace);
  const [editors,allowEditors] = useState(initial.editors);
  const [projects,show] = useState<SharedProject[]>([]);
  const [message,report] = useState('');
  const teamPresenters = scope ? initial.workspace.presenters : null;
  const update = (patch:Partial<BrandRule>) => { setRule({...rule,...patch}); report(''); };
  const changeScope = (id:string) => {
    selectScope(id);
    setRule(initial.projects[id] ?? initial.workspace);
    allowEditors(initial.editors);
    report('');
  };
  const save = (inherit = false) => task.run(async ()=>{
    const value = {...rule,watermark:rule.watermark.trim()};
    const next = scope ? {...initial,projects:{...initial.projects}} : updateWorkspace(initial,value,editors);
    if (scope && inherit) delete next.projects[scope];
    else if (scope) next.projects[scope]=value;
    await savePolicy(team.id,{...team.policy,brand:next});
    setRule(inherit ? initial.workspace : value);
    report(inherit ? 'This project now follows the team defaults.' : 'Saved. Use Brand in existing projects to apply the changes.');
  });
  if (!brandRights(team).can('manage','all')) return <p className="muted">
    {team.name} · {initial.workspace.kit?.name ?? 'No default kit'}. A team administrator manages these settings.
  </p>;
  return <details className="by-rules" onToggle={e=>{
    if (e.currentTarget.open) void task.run(async ({signal})=>{
      const result = await board(team.id,signal);
      signal.throwIfAborted();
      const saved = settings(result.team);
      const active = result.projects.some(p=>p.id===scope) ? scope : '';
      selectScope(active);
      setRule(saved.projects[active] ?? saved.workspace);
      allowEditors(saved.editors);
      show(result.projects);
      report('');
    });
  }}>
    <summary>Team brand settings · {team.name}</summary>
    <p>Set a starting style for new videos and the rules for sharing them. Team requirements apply to every project. Each project can add stricter rules.</p>
    <fieldset disabled={task.busy}>
      <label>Apply to
        <select className="input" value={scope} onChange={e=>changeScope(e.target.value)}>
          <option value="">Whole team</option>
          {projects.map(p=><option key={p.id} value={p.id}>{p.title} {initial.projects[p.id]?'· custom rules':''}</option>)}
        </select>
      </label>
      {!scope && <label><input type="checkbox" checked={editors} onChange={e=>{allowEditors(e.target.checked);report('');}}/> Editors can make, edit and choose kits</label>}
      <label>Default kit
        <select className="input" value={rule.kit ? 'current' : ''} disabled={!!scope && initial.workspace.lock}
          onChange={e=>{
            if (e.target.value==='current') return;
            const kit = kits.find(k=>k.id===e.target.value);
            update({kit:kit ? sharedStyle(kit) : null, lock:kit ? rule.lock : false});
          }}>
          <option value="">No kit</option>
          {rule.kit && <option value="current">{rule.kit.name} · v{rule.kit.revision}</option>}
          {kits.map(k=><option key={k.id} value={k.id}>Use {k.name} · v{k.revision ?? 1}</option>)}
        </select>
      </label>
      <p className="small muted">Team styles include the palette, installed font choices and motion presets. To transfer logos, clips or uploaded fonts, share a kit ZIP separately.</p>
      <label><input type="checkbox" disabled={!rule.kit || !!scope && initial.workspace.lock} checked={rule.lock}
        onChange={e=>update({lock:e.target.checked})}/> Require this kit on all shared videos</label>
      <label>Watermark for every frame
        <input className="input" value={rule.watermark} placeholder="Leave blank for none" maxLength={80}
          disabled={!!scope && !!initial.workspace.watermark} onChange={e=>update({watermark:e.target.value})}/>
      </label>
      <label><input type="checkbox" checked={rule.presenters!==null} disabled={!!scope && !!initial.workspace.presenters}
        onChange={e=>update({presenters:e.target.checked ? [] : null})}/> Limit presenters to approved portraits</label>
      {rule.presenters && <>
        <p className="small muted">Studio needs an approved portrait to render a video. Approval shares the name and a file fingerprint with the team.</p>
        {rule.presenters.map(p=><label key={p.id}><input type="checkbox" checked
          onChange={()=>update({presenters:rule.presenters!.filter(x=>x.id!==p.id)})}/> {p.name} · approved</label>)}
        {teamPresenters ? teamPresenters.filter(p=>!rule.presenters!.some(x=>x.id===p.id)).map(p=>
          <label key={p.id}><input type="checkbox" checked={false} onChange={()=>update({presenters:[...rule.presenters!,p]})}/> {p.name}</label>
        ) : avatars.filter(hasConsent).filter(a=>!rule.presenters!.some(x=>x.id===(sharedAvatarId(a.id) ?? a.id))).map(a=>
          <label key={a.id}><input type="checkbox" checked={false} onChange={()=>void task.run(async ()=>{
            update({presenters:[...rule.presenters!,await approval(store,a)]});
          })}/> {a.name}</label>)}
      </>}
    </fieldset>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    <div className="pg-row">
      <Button variant="primary" disabled={task.busy} onClick={()=>void save()}>Save rules</Button>
      {scope && <Button disabled={task.busy} onClick={()=>void save(true)}>Follow team defaults</Button>}
    </div>
    {message && <p role="status">{message}</p>}
  </details>;
}
