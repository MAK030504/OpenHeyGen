import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { checkReferences, references } from '@openheygen/studio-core';
import { useEffect, useState } from 'react';
import { useTask } from '../../pages/common/use-task.ts';
import { useApp, useCollection } from '../../services.tsx';
import { call, endpoint, requestFor, selectedVideo, titleOf,
  type Credentials, type DeliveryState, type Destination, type Rule, type Trigger } from './delivery-client.ts';

const timings = {now:'As soon as possible',once:'Once at a set time',daily:'Every day',weekly:'Every week',incoming:'On a signed request'};
const date = (ms:number) => new Date(ms).toLocaleString();

function Setup() {
  return <div className="pg-stack">
    <p>Start the delivery service from your OpenHeyGen folder. Keep it running for scheduled work.</p>
    <code>node scripts/connections/serve.mjs --origin {location.origin}</code>
    <p>Choose the connections you need. Set their environment variables before starting the service.</p>
    <p><b>Dropbox</b> · Create a scoped <a href="https://www.dropbox.com/developers/apps" target="_blank" rel="noreferrer">Dropbox app</a> with App folder access.
      Enable <code>files.content.write</code>, register <code>http://localhost:5279/dropbox/callback</code> as a redirect and set <code>DROPBOX_APP_KEY</code> to the app key.</p>
    <p><b>Webhooks</b> · Set <code>STUDIO_WEBHOOK_URL</code> to your trusted HTTPS receiver.
      For outside senders forward only <code>POST /incoming/&lt;rule ID&gt;</code> over HTTPS to {endpoint}. Keep all other paths private.</p>
    <p><b>Automatic rendering</b> · Start <code>node scripts/studio-api.mjs start --origin {location.origin}</code>.
      Use <a href="#/projects?code=1">the developer tools</a> to issue a token with <code>jobs:run</code> and <code>jobs:read</code>.
      Set <code>STUDIO_DEV_TOKEN</code> to that token and send a prepared video project to the service.</p>
    <p>The service keeps the Dropbox grant, signing secrets, rules and queued exports in your private local folder
      <code> ~/.openheygen/connections</code>. Remove rules or disconnect to erase the associated files. The latest 500 log entries contain no tokens.</p>
  </div>;
}

export function Deliveries({initial,close}:{initial:Destination;close:()=>void}) {
  const {store} = useApp();
  const videos = useCollection('exports') ?? [];
  const task = useTask();
  const [entered,enter] = useState('');
  const [key,pair] = useState('');
  const [state,show] = useState<DeliveryState>();
  const [url,authorize] = useState('');
  const [offline,warn] = useState(false);
  const [source,pick] = useState<'export'|'render'>('export');
  const [selected,select] = useState('');
  const [project,setProject] = useState('');
  const [revision,setRevision] = useState(1);
  const [format,setFormat] = useState('mp4');
  const [destination,sendTo] = useState(initial);
  const [trigger,when] = useState<Trigger>('now');
  const [at,changeDate] = useState('');
  const [created,setCreated] = useState<Credentials>();
  const [notice,say] = useState('');
  const video = videos.find(v=>v.id===selected);
  const scheduled = trigger!=='now' && trigger!=='incoming';
  const target = destination==='dropbox' ? 'Dropbox' : state?.receiver;
  const ready = state && (destination==='dropbox' ? state.connected : state.receiver);

  useEffect(()=>{
    if (!key || task.busy) return;
    const control = new AbortController();
    let timer:number;
    const update = async () => {
      try {
        const result = await call<DeliveryState>(key,'/state',control.signal);
        if (control.signal.aborted) return;
        warn(false); show(result);
        if (result.connected) authorize('');
      } catch { if (!control.signal.aborted) warn(true); }
      if (!control.signal.aborted) timer = window.setTimeout(update,3000);
    };
    void update();
    return () => {control.abort(); clearTimeout(timer);};
  },[key,task.busy]);

  const connect = () => task.run(async ({signal})=>{
    const code = entered.trim();
    setCreated(undefined); authorize(''); say('');
    const result = await call<DeliveryState>(code,'/state',signal);
    signal.throwIfAborted();
    show(result); pair(code); enter(''); warn(false);
  });
  const act = (path:string,method:'POST'|'DELETE',done:string) => task.run(async ({signal})=>{
    say('');
    await call(key,path,signal,{method});
    signal.throwIfAborted();
    if (path.endsWith('/'+created?.id) || (path==='/dropbox' && !created?.outgoing)) setCreated(undefined);
    say(done);
  });
  const oauth = () => task.run(async ({signal})=>{
    say('');
    const response = await call<{url:string}>(key,'/dropbox',signal,{method:'POST'});
    if (!['https://dropbox.com','https://www.dropbox.com'].includes(new URL(response.url).origin)) throw Error('Check the Dropbox authorization address.');
    authorize(response.url);
  });
  const save = () => task.run(async ({signal})=>{
    say('');
    if (!ready) throw Error('Connect your destination first.');
    const first = scheduled ? Date.parse(at) : null;
    if (first !== null && !(first > Date.now())) throw Error('Choose a future date and time.');
    if (source==='export' && !video) throw Error('Select a finished export.');
    const rule:Rule = {trigger,destination,first,...(source==='export' ? selectedVideo(video!) :
      {source,project:project.trim(),revision,format})};
    const details = destination==='dropbox'
      ? 'This uploads the full video to the connected account. Each new run creates a separate file.'
      : 'This sends the video ID, format and title, duration and creation date for exports, or the project ID and revision for renders. The file stays here.';
    const schedule = timings[trigger]+(first?' · '+date(first):'');
    if (!confirm([titleOf(rule),target,schedule,details,'The service keeps this rule and any queued video until you remove it. Continue?'].join('\n\n'))) return;
    let file: Blob | undefined;
    if (source==='export' && destination==='dropbox' && video) {
      const original = !video.permissions && video.projectId ? await store.projects.get(video.projectId) : undefined;
      const permissions = video.permissions ?? (original && references(original));
      if (permissions) await checkReferences(store, permissions, 'share');
      signal.throwIfAborted();
      file = (await store.assets.get(video.assetId))?.blob;
      if (!file) throw Error('This video is missing. Export it again first.');
    }
    const keys = await call<Credentials>(key,'/rules',signal,requestFor(rule,file));
    setCreated(keys.incoming || keys.outgoing ? keys : undefined);
    say(keys.incoming || keys.outgoing ? 'Copy the signing details below, then enable delivery.' : 'Delivery saved. Follow it under Activity.');
  });
  return <Modal title="Scheduled deliveries" open width={630} onClose={close}>
    <div className="pg-stack delivery">
      <p>Send a finished video to Dropbox or notify a service when your video is ready. For example, schedule a weekly training video.</p>
      <details open={!state}><summary>Advanced · Set up delivery</summary>
        <Setup />
        <label>Pairing code<input className="input" autoComplete="off" type="password" value={entered} onChange={e=>enter(e.target.value)}/></label>
        <Button variant="primary" disabled={task.busy || !entered.trim()} onClick={()=>void connect()}>Pair this window</Button>
      </details>
      {offline && <Notice tone="danger">Cannot refresh. Check that the service is running and pair again in Advanced.</Notice>}
      {state && <>
        <div className="delivery-block">
          <b>Dropbox</b>
          {!state.oauth && !state.connected ? <p>Set the Dropbox app key in Advanced to connect.</p> : state.connected ? <>
            <p>Connected for file uploads. Access continues after closing this tab.</p>
            <Button disabled={task.busy} onClick={()=>{
              if (confirm('Remove all Dropbox rules, queued files and permissions? Files already sent will stay on Dropbox.'))
                void act('/dropbox','DELETE','Dropbox disconnected.');
            }}>Disconnect Dropbox</Button>
          </> : <>
            <p>Allow uploads to your Dropbox app folder. The service keeps permission for future deliveries until you disconnect.</p>
            {url && <a className="btn" target="_blank" href={url} rel="noreferrer">Continue to Dropbox to approve uploads</a>}
            <Button disabled={task.busy} onClick={()=>void oauth()}>{url ? 'Restart authorization' : 'Connect Dropbox'}</Button>
          </>}
        </div>
        <label>Send to<select className="input" value={destination} onChange={e=>sendTo(e.target.value as Destination)}>
          <option value="dropbox">Dropbox · video file</option>
          <option value="webhook">Webhook · video details only</option>
        </select></label>
        {!ready ? <p>{destination==='dropbox' ? 'Connect Dropbox above first.' : 'Set a receiver in Advanced, then pair again.'}</p> : <>
          <label>Source<select className="input" value={source} onChange={e=>pick(e.target.value as 'render'|'export')}>
            <option value="export">Finished video</option>
            <option disabled={!state.render} value="render">Render a saved revision{!state.render && ' · set up rendering in Advanced'}</option>
          </select></label>
          {source==='export' ? <>
            <label>Video<select className="input" value={selected} onChange={e=>select(e.target.value)}>
              <option value="">Choose an export</option>
              {videos.map(v=><option value={v.id} key={v.id}>{v.title} · {date(v.createdAt)}</option>)}
            </select></label>
            {!videos.length && <a href="#/projects">Export a video in Projects</a>}
          </> : <details open><summary>Advanced · Prepared project</summary>
            <label>Project ID from <a href="#/projects?code=1">the developer tools</a><input className="input" value={project} onChange={e=>setProject(e.target.value)}/></label>
            <label>Revision<input className="input" type="number" min={1} value={revision} onChange={e=>setRevision(Number(e.target.value))}/></label>
            <label>Prepared format<select className="input" value={format} onChange={e=>setFormat(e.target.value)}>
              <option value="mp4">MP4</option><option value="webm">WebM</option>
            </select></label>
          </details>}
          <label>When<select className="input" value={trigger} onChange={e=>when(e.target.value as Trigger)}>
            {Object.entries(timings).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select></label>
          {scheduled && <label>First delivery in local time<input className="input" type="datetime-local" value={at} onChange={e=>changeDate(e.target.value)}/>
            Repeats follow UTC. If the service is asleep, the next start sends one catch-up delivery.</label>}
          {trigger==='incoming' && <p>One signed request runs this exact delivery. The sender cannot change the source or destination.</p>}
          <p>{destination==='webhook' ? 'Send only video details to '+target+'.' : 'Files up to 100 MB. Keep the service running until delivery.'}</p>
          <Button variant="primary" disabled={offline || task.busy || !!created || (source==='export' ? !video : !project || !state.render)}
            onClick={()=>void save()}>Review delivery</Button>
        </>}
        {created && <details open className="delivery-block">
          <summary>Advanced · Copy these secrets now</summary>
          {created.incoming && <>
            <p>Send a signed POST using <a href="https://github.com/standard-webhooks/standard-webhooks/tree/main/libraries/javascript" rel="noreferrer" target="_blank">Standard Webhooks</a>. Use a new event ID for each run, and the same ID for retries.</p>
            <code>{endpoint}/incoming/{created.id}</code>
            <code>{'{"event":"delivery.requested"}'}</code>
            <label>Sender secret<input className="input" readOnly value={created.incoming} onFocus={e=>e.target.select()}/></label>
          </>}
          {created.outgoing && <>
            <p>Configure your receiver to verify Standard Webhooks signatures and ignore duplicate event IDs.</p>
            <label>Receiver secret<input className="input" readOnly value={created.outgoing} onFocus={e=>e.target.select()}/></label>
          </>}
          <p>Secrets are shown once. If you lose them, remove this rule and create another.</p>
          <Button variant="primary" disabled={task.busy} onClick={()=>void act('/rules/'+created.id,'POST','Delivery enabled.')}>Enable delivery</Button>
          <Button disabled={task.busy} onClick={()=>void act('/rules/'+created.id,'DELETE','Draft removed.')}>Discard</Button>
        </details>}
        <h3>Saved deliveries</h3>
        {!state.rules.length && <p>No deliveries yet.</p>}
        {state.rules.map(({id,rule,due,enabled,ready})=><div key={id} className="delivery-block">
          <strong>{titleOf(rule)} · {rule.destination==='dropbox'?'Dropbox':'Webhook'}</strong>
          <p>{!ready ? 'Destination changed. Remove this rule and approve a new one.' : !enabled ? 'Waiting for approval' :
            due ? 'Next delivery · '+date(due) : rule.trigger==='incoming' ? 'Waiting for signed requests' : 'See Activity'}</p>
          <small>{timings[rule.trigger]} · {id.slice(0,8)}</small>
          {rule.trigger==='incoming' && <details><summary>Advanced · Incoming address</summary>
            <code>{endpoint}/incoming/{id}</code>
            <p>Send <code>{'{"event":"delivery.requested"}'}</code> with the sender secret for this rule.</p>
          </details>}
          <Button disabled={task.busy} onClick={()=>{
            if (confirm('Remove this rule, stop queued runs and delete its local delivery copy?')) void act('/rules/'+id,'DELETE','Delivery removed.');
          }}>Remove</Button>
        </div>)}
        <h3>Activity</h3>
        {state.runs.map(run=><div className="delivery-block" key={run.id}>
          <strong>{run.state} · {date(run.created)}</strong>
          <small>Rule {run.rule.slice(0,8)} · Run {run.id.slice(0,8)} · Attempts {run.attempts}</small>
          {run.progress!==null && run.state==='rendering' && <progress aria-label="Render progress" value={run.progress} max={1}/>}
          <p>{run.detail}{run.detail.endsWith('Retrying.') && ' '+date(run.due)}</p>
          {['queued','sending','rendering'].includes(run.state) && <Button disabled={task.busy}
            onClick={()=>void act('/runs/'+run.id,'DELETE','Stopped. A delivery already sent cannot be recalled.')}>Stop run</Button>}
          {['failed','done'].includes(run.state) && <Button disabled={task.busy}
            onClick={()=>{
              if (confirm('Resend with the same delivery ID? The same Dropbox path will be replaced.')) void act('/runs/'+run.id,'POST','Queued another attempt.');
            }}>{run.state==='failed'?'Retry':'Redeliver'}</Button>}
        </div>)}
        {!!state.history.length && <details><summary>Delivery history</summary>
          {state.history.map((entry,i)=><p key={i}>{date(entry.at)} · {entry.run.slice(0,8)} · {entry.detail}</p>)}
        </details>}
      </>}
      {task.busy && <p role="status">Waiting for the delivery service… <Button onClick={task.cancel}>Stop waiting</Button></p>}
      {notice && <p role="status">{notice}</p>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
    </div>
  </Modal>;
}
