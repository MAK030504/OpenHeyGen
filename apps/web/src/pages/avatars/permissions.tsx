import { reviewPermission } from './review.ts';
import type { Asset, Avatar } from '@openheygen/contracts';
import { hasConsent, permitted } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { ConsentFields, consentFrom, NO_CONSENT } from './consent.tsx';
import { Photo } from './confirm.tsx';

type Subject = Avatar | Asset;

export function ReviewSharing({ avatar }: { avatar: Avatar }) {
  const [open, show] = useState(false);
  return <div>
    <p>Uploading this portrait requires permission to share it.</p>
    <Button onClick={() => show(true)}>Review permission for {avatar.name}</Button>
    {open && <Modal open title="Portrait permission" onClose={() => show(false)}>
      <Review item={avatar} back={() => show(false)} />
    </Modal>}
  </div>;
}

export function Permissions({ close }: { close: () => void }) {
  const portraits = useCollection('avatars') ?? [];
  const assets = useCollection('assets') ?? [];
  const projects = useCollection('projects') ?? [];
  const linked = new Set(projects.flatMap(p => p.scenes.map(s => s.audioAssetId)));
  const recordings = assets.filter(a => a.kind === 'audio' && (a.consent || linked.has(a.id)));
  const [item, choose] = useState<Subject>();
  return <Modal open title="Permissions" onClose={close} width={600}>
    {item ? <Review item={item} back={() => choose(undefined)} /> : <div className="pg-stack">
      <p>Review each portrait or recording before editing or sharing it. These local records document your review and cannot verify a person’s identity.</p>
      {([['Portraits', portraits], ['Recordings', recordings]] as const).map(([label, list]) => <section className="pg-stack" key={label}>
        <h3>{label}</h3>
        {!list.length && <p className="muted">No saved {label.toLowerCase()}.</p>}
        {list.map(subject => <div className="pg-row" key={subject.id}>
          <div style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>
            <b>{subject.name}</b>
            <p className="small muted">{!hasConsent(subject) ? 'Needs review' :
              ['Use', permitted(subject,'derive') && 'Edit', permitted(subject,'share') && 'Share'].filter(Boolean).join(' · ')}
              {subject.consent?.expiresAt ? ' · Ends ' + new Date(subject.consent.expiresAt).toLocaleString() : ''}</p>
          </div>
          <Button onClick={() => choose(subject)}>Review {subject.name}</Button>
        </div>)}
      </section>)}
    </div>}
  </Modal>;
}

function Review({item, back}: {item:Subject; back:()=>void}) {
  const {store} = useApp();
  const task = useTask();
  const [draft, edit] = useState(NO_CONSENT);
  const [editAllowed, setEdit] = useState(permitted(item,'derive'));
  const [shareAllowed, setShare] = useState(permitted(item,'share'));
  const [until, setUntil] = useState(() => {
    const date = item.consent?.expiresAt && new Date(item.consent.expiresAt);
    return date ? new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,16) : '';
  });
  const [proof, attach] = useState<File>();
  const portrait = 'photoAssetId' in item;
  const url = useAssetUrl(portrait ? undefined : item.id);
  const save = (withdraw = false) => task.run(async () => {
    const record = consentFrom(draft);
    if (!withdraw) {
      if (!record) throw Error('Confirm whose media this is first.');
      if (until) {
        record.expiresAt = Date.parse(until);
        if (!Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now()) throw Error('Choose an end time in the future.');
      }
      record.derivatives = editAllowed;
      record.sharing = shareAllowed;
    }
    await reviewPermission(store, item, withdraw ? null : record, draft.basis === 'permission' ? proof : undefined);
    back();
  });
  return <div className="pg-stack">
    <h3>{item.name}</h3>
    {portrait ? <div style={{width:110,overflow:'hidden',borderRadius:12}}><Photo avatar={item}/></div> :
      <audio aria-label="Review recording" src={url} controls/>}
    {item.consent?.proofDigest && <details><summary>Previous release</summary>
      <p>{item.consent.note}</p><code style={{overflowWrap:'anywhere'}}>SHA-256 {item.consent.proofDigest}</code></details>}
    <ConsentFields subject={portrait ? 'photo' : 'voice'} value={draft} onChange={edit}/>
    <label className="pg-choice"><input type="checkbox" checked={editAllowed} onChange={e=>setEdit(e.target.checked)}/>Permission includes edited versions</label>
    <label className="pg-choice"><input type="checkbox" checked={shareAllowed} onChange={e=>setShare(e.target.checked)}/>Permission includes sharing files and videos</label>
    {draft.basis === 'permission' && (shareAllowed || editAllowed) && <label className="field">
      Reviewed release from the person named above
      <input type="file" accept="application/pdf,image/*,video/*,audio/*" onChange={e=>attach(e.target.files?.[0])}/>
      <small>Only a fingerprint of the release stays in this browser. Keep the original.</small>
    </label>}
    <label className="field">Permission ends (local time, optional)<input type="datetime-local" className="input" value={until} onChange={e=>setUntil(e.target.value)}/></label>
    <p className="small muted">Withdrawal also blocks new use of derived media here. Files already shared cannot be recalled.</p>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    <div className="pg-row">
      <Button disabled={task.busy} onClick={back}>Back</Button>
      {hasConsent(item) && <Button disabled={task.busy} onClick={()=>void save(true)}>Withdraw permission</Button>}
      <Button disabled={task.busy || !draft.ticked} variant="primary" onClick={()=>void save()}>Save permissions</Button>
    </div>
  </div>;
}
