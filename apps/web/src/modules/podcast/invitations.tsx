import type { Avatar } from '@openheygen/contracts';
import { checkPermission, permitted } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { useRoute } from '../../router.ts';
import { cleanPicture } from '../../pages/common/photo.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { request } from '../../pages/team/client.ts';
import { toBase64 } from '../../pages/projects/project-file.ts';
import { addGuest, guestId, isGuest } from './grants.ts';

interface Invite { id:string; title:string; contact:string; hosting:number; approved:number|null; expires:number }
const list=()=>request<Invite[]>('podcast/list');

export function Invitations({onPick,onRemove}:{onPick:(avatar:Avatar)=>void;onRemove:(id:string)=>void}) {
  const {store,toast}=useApp();
  const token=useRoute().query.get('guest');
  const avatars=(useCollection('avatars') ?? []).filter(a=>permitted(a,'share') && !isGuest(a.id));
  const task=useTask();
  const [invites,show]=useState<Invite[]>();
  const [invited,review]=useState<{name:string;title:string}>();
  const [portrait,select]=useState('');
  const [link,share]=useState<{email:string;url:string;id:string}>();
  const refresh=()=>task.run(async({signal})=>{
    const current=await list();
    signal.throwIfAborted();
    show(current);
    if(token) review(await request<{title:string;name:string}>('podcast/review',{token},signal));
  });
  const decide=(accept:boolean)=>task.run(async({signal})=>{
    if (accept) {
      const avatar=await store.avatars.get(portrait);
      if (!avatar || isGuest(avatar.id)) throw Error('Choose one of your own approved portraits.');
      const photo=await store.assets.get(avatar.photoAssetId);
      if(!photo) throw Error('This picture is unavailable. Choose another avatar.');
      const safe=await cleanPicture(photo.blob,{maxSide:1024});
      const image=(await toBase64(safe)).join('');
      if (!confirm('Let '+invited?.name+' use this portrait for their podcast for 30 days? They may send it to their animation provider and share exported copies. Withdrawing blocks future access. It cannot recall copies already made.')) return;
      await checkPermission(store,avatar,'share');
      await request('podcast/accept',{token,consent:true,name:avatar.name,image},signal);
    } else await request('podcast/decline',{token},signal);
    toast(accept?'Portrait shared for 30 days. You can withdraw access here.':'Invitation declined.');
    review(undefined);
    location.replace('#/podcast');
    show(await list());
  });
  return <details className="pod-invites" open={token ? true : undefined}>
    <summary>Invite a guest or manage shared portraits</summary>
    <p>Sign in to the same <a href="#/account" target="_blank" rel="noopener">workspace service</a> as your guest. You can still use your own avatars offline.</p>
    <Button disabled={task.busy} onClick={()=>void refresh()}>{token?'Check invitation':invites?'Refresh invitations':'Open invitations'}</Button>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    {task.busy && <Button onClick={task.cancel}>Cancel</Button>}
    {token && invited && <>
      <p>{invited.name} invited you to share a portrait for “{invited.title}”. Only the portrait and avatar name will be sent.</p>
      <select className="input" aria-label="Portrait to share" value={portrait} onChange={e=>select(e.target.value)}>
        <option value="">Select your portrait</option>
        {avatars.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      {!avatars.length && <a href="#/avatars" target="_blank" rel="noopener">Add a portrait or review sharing permissions, then reload this invitation</a>}
      <Button disabled={task.busy || !portrait} onClick={()=>void decide(true)}>Review and share</Button>
      <Button disabled={task.busy} onClick={()=>void decide(false)}>Decline</Button>
    </>}
    {!token && invites && <form onSubmit={e=>{
      e.preventDefault();
      const fields=new FormData(e.currentTarget);
      const email=String(fields.get('email') ?? '').trim();
      void task.run(async({signal})=>{
        const result=await request<{token:string;id:string}>('podcast/invite',{email,title:fields.get('title')},signal);
        const url=location.origin+location.pathname+'#/podcast?guest='+encodeURIComponent(result.token);
        share({email,url,id:result.id});
        show(await list());
      });
    }}>
      <input required type="email" className="input" aria-label="Guest email" placeholder="Guest email" maxLength={254} name="email" />
      <input required className="input" aria-label="Episode name" placeholder="Episode name" maxLength={120} name="title" />
      <Button disabled={task.busy} type="submit">Create invitation</Button>
    </form>}
    {link && <>
      <p>Send this one-use link privately to {link.email} within seven days. A local address works only on this computer.</p>
      <input className="input" aria-label="Guest invitation link" readOnly value={link.url} onFocus={e=>e.target.select()}/>
      <a href={'mailto:'+encodeURIComponent(link.email)+'?subject=Podcast%20invitation&body='+encodeURIComponent(link.url)}>Open email draft</a>
    </>}
    {invites?.map(row=><article key={row.id}>
      <p><strong>{row.title}</strong> · {row.contact} · {row.approved?'Shared':'Pending'} until {new Date(row.expires).toLocaleDateString()}</p>
      {row.approved && !!row.hosting && <Button disabled={task.busy} onClick={()=>void task.run(async({signal})=>{
        if(!confirm('Add this shared portrait to your avatar library? Opening it will check permission with this workspace. Obtain approval for any remote animation or publication.')) return;
        onPick(await addGuest(store,row.id,signal));
        toast('Guest selected. Choose the voice to use.');
      })}>Use as guest</Button>}
      <Button disabled={task.busy} onClick={()=>void task.run(async({signal})=>{
        if(!confirm('Withdraw this invitation and stop future access to the portrait? Previously exported files will stay available.')) return;
        await request('podcast/withdraw',{id:row.id},signal);
        if(link?.id===row.id) share(undefined);
        if(row.hosting && row.approved) {
          onRemove(guestId(row.id));
          await store.avatars.remove(guestId(row.id));
        }
        show(await list());
      })}>Withdraw {row.approved?'access':'invitation'}</Button>
    </article>)}
  </details>;
}
