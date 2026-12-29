import { Button, Field } from '@openheygen/ui-theme';
import { useState } from 'react';
import type { Board } from './client.ts';

export type Action = (name:string, data:Record<string,unknown>,message:string)=>void;
type Props = {state:Board;act:Action};

function FolderAccess({state,act,folder}:{folder?:Board['folders'][number]} & Props) {
  return <details>
    <summary>{folder ? folder.name + (folder.restricted ? ' · restricted' : ' · team editors') : 'New shared folder'}</summary>
    <form className="pg-form" onSubmit={e=>{
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      act('folder',{id:folder?.id,name:values.get('name'),restricted:values.has('restricted'),members:values.getAll('member')},'Folder access saved.');
    }}>
      <Field label="Folder name"><input name="name" className="input" defaultValue={folder?.name} placeholder="Product launch" maxLength={120} required/></Field>
      <label className="pg-choice"><input name="restricted" type="checkbox" defaultChecked={folder?.restricted}/>
        Limit access to administrators and selected people</label>
      <p className="muted">Guests only see folders where you select them. Editors can see every unrestricted folder. Removing access ends their editing turn and prevents new downloads.</p>
      {state.members.filter(m=>['editor','guest'].includes(m.role)).map(m=>
        <label key={m.id} className="pg-choice"><input type="checkbox" name="member" value={m.userId} defaultChecked={folder?.members.includes(m.userId)}/>{m.name} · {m.role}</label>)}
      <Button type="submit">{folder?'Save folder':'Create folder'}</Button>
    </form>
  </details>;
}

export function Members({state,act}:{state:Board;act:Action}) {
  const {team,members,me,invitations} = state;
  const [copied,setCopied] = useState('');
  const owner = team.role==='owner';
  const admin = owner || team.role==='admin';
  const roles = <><option value="guest">Guest reviewer</option><option value="editor">Editor</option>{owner && <option value="admin">Administrator</option>}</>;
  return <>
    <section className="pg-panel team-box">
      <h2>People</h2>
      <ul>{members.map(m=><li key={m.id} className="pg-row">
        <span>{m.name}{m.userId===me ? ' (you)' : ''}{m.email && <small> · {m.email}</small>}</span>
        {admin && m.role!=='owner' && m.userId!==me && (owner || m.role!=='admin') ?
          <><select className="input" aria-label={'Access for '+m.name} style={{maxWidth:190}} value={m.role} onChange={e=>{
            if (confirm('Change access for '+m.name+'? This clears their folder selections and active editing turn.')) act('role',{id:m.id,role:e.target.value},'Access changed.');
          }}>{roles}</select>
          <Button variant="danger" onClick={()=>{
            if (confirm('Remove '+m.name+' from this workspace?')) act('remove',{id:m.id},'Member removed.');
          }}>Remove</Button></> : <b>{m.role}</b>}
      </li>)}</ul>
      {admin && <>
        <form className="pg-form" onSubmit={e=>{
          e.preventDefault();
          act('invite',Object.fromEntries(new FormData(e.currentTarget)),'Invitation ready. Copy the private link below.');
        }}>
          <Field label="Invite someone"><input className="input" name="email" type="email" required placeholder="colleague@example.org"/></Field>
          <Field label="Access"><select className="input" name="role">{roles}</select></Field>
          <p className="muted">Send your private link only to this address. Anyone with the link can register using that email address. It works once, for two days. After a guest joins, give them access to a folder below.</p>
          <Button type="submit">Make invitation link</Button>
        </form>
        {invitations.length>0 && <h3>Your pending invitations</h3>}
        <ul>{invitations.map(i=>{
          const link = location.origin+'/#/account?join='+encodeURIComponent(i.id);
          return <li key={i.id} className="pg-stack">
            <p>{i.email} · {i.role} · expires {new Date(i.expiresAt).toLocaleString()}</p>
            <input readOnly className="input" aria-label={'Invitation for '+i.email} value={link} onFocus={e=>e.target.select()}/>
            <div className="pg-row"><Button onClick={async()=>{
              try { await navigator.clipboard.writeText(link); setCopied(i.id); }
              catch { setCopied('manual'); }
            }}>{copied===i.id?'Copied':'Copy invitation'}</Button>
            <a href={'mailto:'+encodeURIComponent(i.email)+'?subject='+encodeURIComponent('Join '+team.name)+'&body='+encodeURIComponent(link)}>Open email draft</a>
            <Button onClick={()=>act('cancel',{id:i.id},'Invitation withdrawn.')}>Withdraw</Button></div>
          </li>;
        })}</ul>
        {copied==='manual' && <p role="status">Select the link above and copy it manually.</p>}
      </>}
    </section>
    {admin && <section className="pg-panel team-box"><h2>Folder access</h2>
      {state.folders.map(f=><FolderAccess key={JSON.stringify(f)} folder={f} state={state} act={act}/>)}
      <FolderAccess key={state.folders.length} state={state} act={act}/>
    </section>}
  </>;
}
