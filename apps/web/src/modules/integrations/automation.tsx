import type { ExportedVideo, VoiceChoice } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { runBatch } from '../../pages/batch/queue.ts';
import { readDocument } from '../../pages/common/draft-text.ts';
import { draftProject } from '../../pages/common/projects.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { parseRows } from './tools.tsx';

export function webhookAddress(value:string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw Error('Enter a trusted HTTPS URL without a login or fragment.');
  return url;
}
export function eventFor(video: ExportedVideo) {
  const {id, title, durationSec, mimeType, createdAt} = video;
  return { event:'video.ready', id, title, durationSec, mimeType, createdAt };
}
export async function deliver(url:URL, videos:ExportedVideo[], signal:AbortSignal, send = fetch) {
  for (const [i, video] of videos.entries()) {
    signal.throwIfAborted();
    const res = await send(webhookAddress(url.href), {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(eventFor(video)),
      redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal
    }).catch(()=>{throw Error('Delivery of event ' + (i+1) + ' could not be confirmed. Check the receiver and its CORS policy before retrying.');});
    if (!res.ok) throw Error('Receiver returned HTTP ' + res.status + ' on event ' + (i+1) + '. Check delivery before retrying.');
  }
}

export function Automation({webhooks,close,background}:{webhooks:boolean;close:()=>void;background:()=>void}) {
  const app = useApp(); const task = useTask();
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const videos = useCollection('exports') ?? [];
  const [voice,assign] = useState<VoiceChoice|null>(null);
  const [choosing,choose] = useState(false);
  const [selected,select] = useState('');
  const [address,setAddress] = useState('');
  const [rows,change] = useState<ReturnType<typeof parseRows>>([]);
  const [status,progress] = useState('');
  const read = (file:File)=>task.run(async ({signal})=>{
    change([]); progress('');
    if (file.size > 1_048_576) throw Error('Choose a file up to 1 MB.');
    const kind = /\.csv$/i.test(file.name) ? 'Spreadsheets' : /\.ics$/i.test(file.name) ? 'Calendar' : 'Documents';
    const data = parseRows(kind,kind==='Documents' ? await readDocument(file) : await file.text());
    if (!data.length || data.length>100) throw Error('Choose between 1 and 100 entries.');
    if (data.some(r=>r.scripts.join('').length>2000)) throw Error('Shorten each entry to 2,000 characters.');
    signal.throwIfAborted(); change(data);
  });
  const run = ()=>task.run(async ({signal})=>{
    progress('');
    const url = address.trim() ? webhookAddress(address.trim()) : null;
    if (webhooks && !url) throw Error('Enter the HTTPS address of the receiver.');
    let exports = videos.filter(v=>v.id===selected);
    if (!webhooks) {
      const avatar = avatars.find(a=>a.id===selected);
      const speaker = voice ?? avatar?.voice;
      if (!avatar || !speaker) throw Error('Choose an avatar and voice.');
      const projects = rows.map(row=>draftProject({...row, avatarId:avatar.id, voice:speaker}));
      await runBatch({app,projects,signal,progress});
      signal.throwIfAborted();
      exports = (await app.store.exports.list()).filter(v=>projects.some(p=>p.id===v.projectId));
      if (!exports.length) return;
      progress('Saved ' + exports.length + ' exports.');
    }
    if (!url || !exports.length) return;
    if (!confirm('Send ' + exports.length + ' video metadata events to ' + url.origin +
      '? Each includes ID, title, duration, format and creation time. The video file stays here.')) return;
    await deliver(url,exports,signal);
    progress('Delivered ' + exports.length + ' events.');
  });
  return <><Modal title={webhooks?'Webhooks':'Automation Tools'} open onClose={close} width={560}>
    <div className="pg-stack">
      <Button disabled={task.busy} onClick={background}>Schedule delivery or receive signed requests</Button>
      <p>Keep the delivery service running to continue after closing this tab. For a one-time send while this tab is open, use the controls below.</p>
      {webhooks ? <label>Finished video<select className="input" disabled={task.busy} value={selected} onChange={e=>select(e.target.value)}>
        <option value="">Choose a video</option>{videos.map(v=><option value={v.id} key={v.id}>{v.title}</option>)}
      </select></label> : <>
        <p>Turn a CSV with a script column, a calendar or a text document into videos. Review the cost first. You can resume interrupted projects in <a href="#/batch">Batch mode</a>.</p>
        <input type="file" accept=".csv,.txt,.md,.srt,.vtt,.ics" disabled={task.busy} onChange={e=>{const file=e.target.files?.[0]; if(file) void read(file); e.target.value='';}} />
        {rows.length>0 && <ol style={{maxHeight:'20vh',overflow:'auto'}}>{rows.map((r,i)=><li key={i}>{r.title}</li>)}</ol>}
        <label>Avatar and voice<select className="input" disabled={task.busy} value={selected} onChange={e=>select(e.target.value)}>
          <option value="">Pick a presenter</option>{avatars.map(a=><option key={a.id} value={a.id}>{a.name} · {a.voice?.name || 'Choose a voice'}</option>)}
        </select></label>
        <Button disabled={task.busy} onClick={()=>choose(true)}>{voice?.name ?? 'Pick a voice or use avatar default'}</Button>
        <a href="#/avatars">Manage avatars</a>
      </>}
      <label>HTTPS webhook {webhooks?'':'(optional)'}<input type="url" autoComplete="off" className="input" value={address} disabled={task.busy} placeholder="https://your-service.example/events" onChange={e=>setAddress(e.target.value)} /></label>
      <p>Review before sending. Sends JSON metadata only to a CORS-enabled receiver, once per export. No automatic retries. Use the video ID to deduplicate events.</p>
      {task.busy ? <Button onClick={task.cancel}>Stop</Button> : <Button variant="primary" disabled={!selected || (webhooks?!address:!rows.length)} onClick={()=>void run()}>{webhooks?'Review delivery':'Review batch'}</Button>}
      {status && <p role="status">{status}</p>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      <a href="#/videos">View exports</a>
    </div>
  </Modal>{choosing && <VoiceDialog open value={voice} onClose={()=>choose(false)} onPick={v=>{assign(v);choose(false);}}/>}</>;
}
