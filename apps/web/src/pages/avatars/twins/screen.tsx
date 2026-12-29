import { useCallback, useEffect, useState } from 'react';
import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../../services.tsx';
import { inspect } from '../../../modules/common/files.tsx';
import { useTask } from '../../common/use-task.ts';
import { useTabDraft } from '../../common/tab-draft.ts';
import { PillTabs, Sheet } from '../sheet.tsx';
import { twins, type TwinItem, type TwinPage, type Setup } from './client.ts';
import { Enroll } from './enroll.tsx';
import './twins.css';

type Tab = 'train' | 'faces' | 'videos';
const initial = { script: '' };

function TwinVideo({ twin, complete }: { twin: TwinItem; complete: (item: TwinItem) => void }) {
  const { draft, patch } = useTabDraft('twin.' + twin.id, initial);
  const task = useTask();
  const generate = () => {
    if (!confirm('Confirm this performer still permits this script in their voice and likeness. Send the script to Tavus and charge your account?')) return;
    void task.run(({ signal }) => twins<TwinItem>({
      action: 'generate', id: twin.id, script: draft.script, permission: true, confirmed: true,
    }, signal)).then(item => { if (item) complete(item); });
  };
  return <div className="pg-stack">
    <Field label={'Script for ' + twin.name}>
      <textarea className="input" rows={4} maxLength={2000} value={draft.script} disabled={task.busy}
        onChange={e => patch({script:e.target.value})} placeholder="Welcome to our greenhouse. Let’s see what grew this week."/>
    </Field>
    <p>The account pays for each video. Your script stays in this tab until you submit it.</p>
    {task.busy ? <Button onClick={task.cancel}>Stop waiting · check Videos before retrying</Button> :
      <Button variant="primary" disabled={!draft.script.trim()} onClick={generate}>Generate paid video</Button>}
    {task.error && <Notice tone="danger">{task.error} Check Videos before retrying.</Notice>}
  </div>;
}

function Finished({ video }: { video: TwinItem }) {
  const { store } = useApp();
  const [saved, setSaved] = useState(false);
  const task = useTask();
  const save = () => task.run(async ({signal}) => {
    const fresh = await twins<TwinItem>({ action: 'video', id: video.id }, signal);
    if (!fresh.url) throw Error('Refresh the video to get a new download.');
    const result = await fetch(fresh.url, { credentials:'omit', signal, referrerPolicy:'no-referrer' });
    if (!result.ok) throw Error('Could not retrieve the video.');
    const media = await inspect(await result.blob(), fresh.name);
    signal.throwIfAborted();
    await store.addAsset({ kind:'video', blob:media.blob, name:media.name, creative: {kind:'video'} });
    setSaved(true);
  });
  return <>
    <video src={video.url} controls playsInline preload="none" aria-label={video.name}/>
    <div className="pg-row">
      {task.busy ? <Button onClick={task.cancel}>Cancel download</Button> :
        <Button variant="primary" disabled={saved} onClick={save}>{saved ? 'Saved in Media' : 'Save to Media'}</Button>}
      <a className="btn" href={video.url} target="_blank" rel="noreferrer" download>Open download</a>
    </div>
    {task.error && <Notice tone="danger">{task.error} Open the download and import the file in Media.</Notice>}
  </>;
}

function Rejection({ row, retry }: { row: TwinItem; retry: (name: string) => void }) {
  const [reason, show] = useState(row.reason);
  const task = useTask();
  return <>
    {!reason && <Button disabled={task.busy} onClick={() => void task.run(async ({signal}) => {
      const detail = await twins<TwinItem>({action:'status', id:row.id}, signal);
      if (!signal.aborted) show(detail.reason || 'No further information. Check the camera, lighting and sound before recording again.');
    })}>Check reason</Button>}
    {reason && <p>{reason}</p>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    <Button onClick={() => retry(row.name)}>Review a new recording</Button>
  </>;
}

function status(row: TwinItem) {
  if (row.status === 'error') return row.reason || 'The provider rejected the request.';
  if (row.status === 'started') return 'Training';
  if (row.status === 'completed') {
    if (row.model !== 'phoenix-4.5' || row.tuning === 'completed') return 'Ready';
    return row.tuning === 'error' ? 'Fine-tuning failed. Only a watermarked preview is available.' :
      'Watermarked preview ready. Full training is pending.';
  }
  return row.status;
}

function Account({ tab, complete, retry, recent }: {
  tab: Exclude<Tab,'train'>; complete: (item: TwinItem) => void; retry: (name: string) => void; recent?: TwinItem;
}) {
  const [list, setList] = useState<TwinPage>();
  const [page, change] = useState(0);
  const [selected, select] = useState<string>();
  const [paused, pause] = useState(false);
  const [notice, say] = useState('');
  const { run, busy, cancel, error } = useTask();
  const faces = tab === 'faces';
  const refresh = useCallback(() => run(async ({signal}) => {
    const result = await twins<TwinPage>({action:tab,page},signal);
    if (!signal.aborted) setList(result);
  }),[run,tab,page]);
  useEffect(() => {
    void refresh();
    return cancel;
  },[refresh,cancel]);
  useEffect(() => {
    if (busy || error || paused || !list) return;
    const timer = setTimeout(() => void refresh(), 15_000);
    return () => clearTimeout(timer);
  }, [busy,error,paused,list,refresh]);
  const remove = (item: TwinItem) => {
    if (!confirm(faces
      ? 'Permanently delete ' + item.name + ' and its training assets at Tavus? Everyone using that twin loses future access. Existing videos and storage copies are separate. Deletion may not stop charges already incurred.'
      : 'Permanently delete ' + item.name + ' from Tavus? Downloaded copies will remain. Deletion may not stop charges already incurred.')) return;
    void run(async ({signal}) => {
      await twins({ action:faces?'withdraw':'remove-video', id:item.id, confirmed:true }, signal);
      if (signal.aborted) return;
      say(faces ? 'Twin withdrawn. Remove any separate training copy from private storage.' : 'Video removed from the account.');
      setList(old => old && {...old,rows:old.rows.filter(row=>row.id!==item.id)});
      select(undefined);
    });
  };
  const turn = (n: number) => { setList(undefined); change(n); say(''); select(undefined); };
  return <>
    <div className="pg-row">
      <Button onClick={refresh} disabled={busy}>Refresh account</Button>
      <Button onClick={() => pause(!paused)}>{paused ? 'Resume updates' : 'Pause updates'}</Button>
      {busy && <span role="status">Checking the account…</span>}
    </div>
    {notice && <Notice>{notice}</Notice>}
    {recent && !notice && <p role="status">Submitted {recent.name || recent.id} · {recent.status}. The account keeps your jobs if you leave.</p>}
    {error && <Notice tone="danger">{error} Refresh to see the latest account state.</Notice>}
    {!busy && !error && list && !list.rows.length && <p>No {faces ? 'personal twins' : 'twin videos'} on this page.</p>}
    {list?.rows.map(row => <article className="twin-card" key={row.id}>
      <h2>{row.name || row.id}</h2>
      <p>{status(row)}{row.progress && ' · ' + row.progress}</p>
      {faces && row.status === 'error' && <Rejection row={row} retry={retry}/>}
      {faces && row.status === 'completed' && !error &&
        (selected === row.id ? <TwinVideo twin={row} complete={complete}/> :
          <Button variant="primary" onClick={() => select(row.id)}>Use this twin</Button>)}
      {!faces && row.url && !error && <Finished video={row}/>}
      <div className="pg-row">
        <Button variant="danger" disabled={busy} onClick={() => remove(row)}>
          {faces ? row.status==='started' ? 'Delete training request' : 'Withdraw and delete twin' :
            row.status==='queued' || row.status==='generating' ? 'Delete video request' : 'Delete video'}
        </Button>
      </div>
    </article>)}
    {(page > 0 || list?.more) && <div className="pg-row">
      <Button disabled={busy || !page} onClick={() => turn(page-1)}>Previous</Button>
      <span>Page {page+1}</span>
      <Button disabled={busy || !list?.more} onClick={() => turn(page+1)}>Next</Button>
    </div>}
  </>;
}

export function TwinStudio() {
  const [tab, setTab] = useState<Tab>('train');
  const [setup, setSetup] = useState<Setup>();
  const [recent, submitted] = useState<TwinItem>();
  const [name, rename] = useState('');
  const { run, busy, error } = useTask();
  const check = useCallback(() => run(async ({signal}) => {
    const settings = await twins<Setup>({action:'setup'},signal);
    if (!signal.aborted) setSetup(settings);
  }),[run]);
  useEffect(() => { void check(); },[check]);
  const configured = !!setup?.account && !!setup.storage && !error;
  const open = (next: Tab, item?: TwinItem, retryName='') => { submitted(item); rename(retryName); setTab(next); };
  return <Sheet title="Digital twins" intro="Record a consenting performer once and turn new scripts into videos with their face and voice.">
    <div className="twins">
      <a href="#/avatars">Back to avatars</a>
      <div className="twin-card">
        <p>Training and videos use a paid Tavus account. Recordings stay on this device until you approve training.</p>
        {error && <Notice tone="warn">{error}</Notice>}
        <div className="pg-row">
          <a href="#/settings">Connect this computer</a>
          <Button onClick={check} disabled={busy}>Check setup</Button>
          {setup && !error && <span>{setup.account ? 'Account configured' : 'Account needed'} · {setup.storage ? 'Storage configured' : 'Storage needed to train'}</span>}
        </div>
        <details open={!configured}>
          <summary>Advanced · account and private storage</summary>
          <p>In the local runner environment set TAVUS_API_KEY for a plan with video training. Restart the runner and reconnect. Each account sees its own twins. Anyone with this runner’s pairing token can use or remove them.</p>
          <p>To train, set TWIN_BUCKET to a private Amazon S3 bucket without dots. Set AWS_REGION, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY with GetObject, PutObject and DeleteObject permissions only for twin-training/*. Keep credentials valid for at least 25 hours.</p>
          <p>Keep public access blocked. Allow cross-origin PUT requests from {location.origin} with headers Content-Type, If-None-Match and x-amz-checksum-sha256. Expire all versions under twin-training/ after two days. The provider gets a private read link valid for 25 hours.</p>
          <p>Deleting a twin stops future use across this provider account. It cannot recall downloaded copies or separately saved videos. Remove those individually. A voice linked to an original face follows provider retention rules.</p>
          <a href="https://docs.tavus.io/sections/faces/phoenix-45-video-requirements" target="_blank" rel="noreferrer">Recording requirements</a>
          {' · '}<a href="./twin-recorder-license.txt" target="_blank" rel="noreferrer">Recorder license</a>
        </details>
      </div>
      <PillTabs<Tab> label="Digital twins" value={tab} onChange={value => open(value)} options={[
        { value:'train', label:'Train' }, { value:'faces', label:'My twins' }, { value:'videos', label:'Videos' },
      ]}/>
      {tab === 'train' ? <Enroll key={name} initialName={name} configured={configured} complete={item => open('faces',item)}/> :
        setup?.account && !error ? <Account key={tab} tab={tab} recent={recent} complete={item => open('videos',item)}
          retry={value => open('train',undefined,value)}/> : <p>Connect your account above to see saved twins and videos.</p>}
    </div>
  </Sheet>;
}
