import type { Aspect, ExportedVideo, VoiceChoice } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { ChooseAvatar } from '../../pages/batch/choose.tsx';
import { runBatch } from '../../pages/batch/queue.ts';
import { batchRows, forgetBatch, pendingIds } from '../../pages/batch/state.ts';
import { BatchResults } from '../../pages/batch/results.tsx';
import { SetupNotice, DataNote } from '../../pages/common/sources.tsx';
import { ASPECTS } from '../../pages/common/ui.tsx';
import { plural } from '../../pages/common/format.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { checkedDraft, type ImportRow } from './template-sheets.ts';
import '../../pages/batch/batch.css';
import './spreadsheet.css';

export function webhookAddress(value: string) {
  const message = 'Enter a trusted HTTPS URL without a login or fragment.';
  let url: URL;
  try { url = new URL(value); }
  catch { throw Error(message); }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw Error(message);
  return url;
}

export function eventFor(video: ExportedVideo) {
  const { id, title, durationSec, mimeType, createdAt } = video;
  return { event: 'video.ready', id, title, durationSec, mimeType, createdAt };
}

export async function deliver(url: URL, videos: ExportedVideo[], signal: AbortSignal, send = fetch,
  delivered?: (id: string) => void) {
  for (const [i, video] of videos.entries()) {
    signal.throwIfAborted();
    const res = await send(webhookAddress(url.href), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eventFor(video)),
      redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal,
    }).catch(() => {
      throw Error('Delivery of event ' + (i + 1) + ' could not be confirmed. Check the receiver and its CORS policy before retrying.');
    });
    if (!res.ok) throw Error('Receiver returned HTTP ' + res.status + ' on event ' + (i + 1) + '. Check delivery before retrying.');
    delivered?.(video.id);
  }
}

function SendEvents({ videos }: { videos: ExportedVideo[] }) {
  const task = useTask();
  const [address, setAddress] = useState('');
  const [sent, record] = useState<string[]>([]);
  const [stopped, stop] = useState(false);
  const remaining = videos.filter(v => !sent.includes(v.id));
  const next = remaining[0];
  const send = () => task.run(async ({ signal }) => {
    const url = webhookAddress(address.trim());
    if (!confirm('Send ' + plural(remaining.length, 'notice') + ' to ' + url.origin +
      '? Each includes the video ID, title, duration, format and creation time. The video stays here.')) return;
    stop(false);
    await deliver(url, remaining, signal, fetch, id => {
      if (!signal.aborted) record(previous => [...previous, id]);
    });
  });
  return <>
    <p>Notify another service when a video is ready. Only the video details leave this browser.</p>
    <label>HTTPS webhook
      <input type="url" autoComplete="off" className="input" value={address} disabled={task.busy}
        placeholder="https://your-service.example/events" onChange={e => {
          setAddress(e.target.value);
          stop(false);
          record([]);
          task.cancel();
        }}/>
    </label>
    <details>
      <summary>Advanced · Delivery format</summary>
      <p>Allow cross-origin JSON requests from {location.origin}. Use the video ID to ignore duplicates. There are no automatic retries.</p>
      {next && <pre>{JSON.stringify(eventFor(next), null, 2)}</pre>}
    </details>
    {task.busy ? <Button onClick={() => { task.cancel(); stop(true); }}>Stop sending</Button>
      : next && <Button variant="primary" disabled={!address.trim()} onClick={() => void send()}>Review delivery</Button>}
    {(sent.length > 0 || task.busy) && <p role="status">{videos.length - remaining.length} of {videos.length} notices delivered.</p>}
    {stopped && <Notice tone="warn">Stopped waiting for a reply. Check the receiver before sending again.</Notice>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </>;
}

export function Webhooks({ close, background }: { close: () => void; background: () => void }) {
  const videos = useCollection('exports');
  const [selected, select] = useState('');
  const video = videos?.find(v => v.id === selected);
  return <Modal title="Webhooks" open onClose={close}>
    <div className="pg-stack sheet-intake">
      <p>Send a one-time notice for a finished video, or use the local delivery service for schedules and signed requests.</p>
      <Button onClick={background}>Schedule delivery or receive signed requests</Button>
      {!videos ? <p role="status">Loading videos…</p> : !videos.length ? <a href="#/projects">Export a video in Projects</a> : <>
        <label>Finished video
          <select className="input" value={selected} onChange={e => select(e.target.value)}>
            <option value="">Choose a video</option>
            {videos.map(v => <option value={v.id} key={v.id}>{v.title} · {new Date(v.createdAt).toLocaleString()}</option>)}
          </select>
        </label>
        {video && <SendEvents key={video.id} videos={[video]}/>}
      </>}
      <a href="#/videos">View exports</a>
    </div>
  </Modal>;
}

interface BatchProps {
  rows: ImportRow[];
  close: () => void;
  back: () => void;
}

/** Imported scripts go through the same consent, cost review and resumable queue as Batch mode. */
export function RenderBatch({ rows, close, back }: BatchProps) {
  const app = useApp();
  const task = useTask();
  const queue = batchRows.use();
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const assets = useCollection('assets');
  const videos = useCollection('exports') ?? [];
  const [ids, identify] = useState<string[]>([]);
  const [portrait, select] = useState('');
  const [voice, assign] = useState<VoiceChoice | null>(null);
  const [aspect, shape] = useState<Aspect>('16:9');
  const [picker, choose] = useState<'presenter' | 'voice'>();
  const [status, progress] = useState('');
  const avatar = avatars.find(a => a.id === portrait);
  const speaker = voice ?? avatar?.voice ?? null;
  const source = app.bound('voice');
  const compatible = speaker && source && source.adapter.manifest.id === speaker.providerId;
  const ready = avatar && compatible && app.bound('talking-photo');
  const template = rows[0]?.template;
  const ours = ids.length > 0 && ids.length === queue.length && queue.every((row, i) => row.id === ids[i]);
  const unfinished = pendingIds(queue).length > 0;
  const finished = ours ? queue.flatMap(row => {
    const video = videos.find(v => v.id === row.output && v.projectId === row.id);
    return row.status === 'done' && video ? [video] : [];
  }) : [];

  const render = () => task.run(async ({ signal }) => {
    if (!ready || !speaker || !avatar) return;
    progress('Checking templates and media…');
    const projects = [];
    for (const row of rows) {
      const project = await checkedDraft(app.store, row, signal);
      if (!row.template) project.aspect = aspect;
      for (const scene of project.scenes) {
        scene.avatarId = avatar.id;
        scene.voice = speaker;
        scene.audioAssetId = null;
        delete scene.silentDurationSec;
      }
      projects.push(project);
    }
    identify(projects.map(p => p.id));
    progress('Checking costs and permissions…');
    await runBatch({ app, projects, signal, progress });
  });

  return <>
    <Modal title={ours ? 'Batch results' : 'Video setup'} open onClose={close} width={620}>
      <div className="pg-stack sheet-intake">
        {ours || unfinished ? <>
          {!ours && <Notice>Finish or clear the previous batch first. Your imported drafts will stay in this window.</Notice>}
          <BatchResults rows={queue} assets={assets} busy={task.busy}
            retry={only => {
              progress('Checking saved scenes…');
              void task.run(({ signal }) => runBatch({ app, signal, progress, only }));
            }}
            clear={() => { progress('Clearing the queue…'); void task.run(forgetBatch); }}
            save={work => { progress('Preparing download…'); void task.run(({ signal }) => work(signal)); }}/>
          {ours && !unfinished && !task.busy && finished.length === rows.length &&
            <details><summary>Send a notice for each video</summary>
              <div className="pg-stack"><SendEvents videos={finished}/></div>
            </details>}
          <a href="#/videos">View exports</a>
        </> : <>
          <p>Make {plural(rows.length, 'video')} with one presenter and voice. Each video also stays in Projects for editing.</p>
          <ol aria-label="Videos to create">{rows.map((row, i) => <li key={i} dir="auto">{row.title}</li>)}</ol>
          {template ? <p>Keeping the {template.aspect} template layout. Your selected presenter and voice replace any presenters and narration in these copies.</p> :
          <label>Video shape
            <select className="input" disabled={task.busy} value={aspect} onChange={e => shape(e.target.value as Aspect)}>
              {ASPECTS.map(a => <option key={a.value} value={a.value}>{a.name} · {a.value}</option>)}
            </select>
          </label>}
          <div className="sheet-actions">
            <Button disabled={task.busy} onClick={() => choose('presenter')}>{avatar?.name || 'Choose a presenter'}</Button>
            <Button disabled={task.busy || !source} onClick={() => choose('voice')}>{speaker?.name || 'Choose a voice'}</Button>
            {voice && <Button disabled={task.busy} onClick={() => assign(null)}>Reset voice</Button>}
          </div>
          <SetupNotice stage="voice" purpose="Narration"/>
          <SetupNotice stage="talking-photo" purpose="The presenter"/>
          {speaker && source && !compatible && <Notice tone="warn">Choose a voice from {source.adapter.manifest.name} to continue.</Notice>}
          <DataNote stage="voice"/>
          <DataNote stage="talking-photo"/>
          <p>Review the cost before starting. Keep this tab open until all videos finish. You can send a notice for each saved video afterwards.</p>
          <Button variant="primary" disabled={task.busy || !ready} onClick={() => void render()}>Review batch</Button>
        </>}
        {task.busy && <div className="sheet-actions">
          <span role="status">{status}</span>
          <Button onClick={task.cancel}>Stop</Button>
        </div>}
        {task.warning && <Notice tone="warn">{task.warning}</Notice>}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
        {!task.busy && <Button onClick={back}>Back to drafts</Button>}
        <p>Reopen interrupted work in <a href="#/batch">Batch mode</a>.</p>
      </div>
    </Modal>
    {picker === 'presenter' && <ChooseAvatar open initialPublic={!avatars.length} avatars={avatars} used={[]}
      onClose={() => choose(undefined)} onPick={id => { select(id); choose(undefined); }}/>}
    {picker === 'voice' && <VoiceDialog open value={compatible ? speaker : null}
      onClose={() => choose(undefined)} onPick={value => { assign(value); choose(undefined); }}/>}
  </>;
}
