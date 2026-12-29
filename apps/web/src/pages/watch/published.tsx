import type { ExportedVideo } from '@openheygen/contracts';
import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../services.tsx';
import { clock, download, fileName } from '../common/format.ts';
import { messageOf, useTask } from '../common/use-task.ts';
import { connect, connected, publisher, type Entry, type Link, type Publisher, type Report } from './host.ts';

interface Props { video?:ExportedVideo; jump?:(seconds:number)=>void }
const loopback = 'http://127.0.0.1:7732';
const expired = (link:Link) => link.expires !== null && link.expires <= Date.now();
function linkState(link:Link) {
  if (link.state === 'draft' || link.state === 'uploaded') return 'unpublished';
  return link.state === 'live' && expired(link) ? 'expired' : link.state;
}

export function Published({video,jump}:Props) {
  const [client,set] = useState(connected);
  const task = useTask();
  const use = (value?:Publisher) => { connect(value); set(value); };
  if (client) return <div className="ov-stack ov-published">
    <div className="pg-row"><strong>{client.origin}</strong><Button onClick={()=>use()}>Disconnect</Button></div>
    <Management key={video?.id} client={client} video={video} jump={jump} />
  </div>;
  return <form className="ov-stack ov-published" onSubmit={event=>{
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void task.run(async ({signal})=>{
      const target = publisher(String(form.get('origin')),String(form.get('code')));
      await target.list(signal);
      signal.throwIfAborted();
      use(target);
    });
  }}>
    <p>Connect your review service to share a private video link, collect feedback and see what people watched.</p>
    <details>
      <summary>Advanced · Set up your own review service</summary>
      <p>From the installed project folder, start the service with this command.</p>
      <code>node apps/runner/src/review/host.mjs --studio {location.origin}</code>
      <p>The local address works on this computer only. For other viewers, use your own dedicated HTTPS site. Forward requests to port 7732 on the same machine, preserve the Host header and add <code>--public https://review.example.org</code> with your site address. Keep the service running while people view links.</p>
      <p>Use a private host you trust. The publishing code manages all reviews there. It stays in memory until you disconnect or reload.</p>
    </details>
    <Field label="Review service address"><input name="origin" type="url" required defaultValue={loopback} /></Field>
    <Field label="Private publishing code"><input name="code" type="password" autoComplete="off" required /></Field>
    <Button type="submit" variant="primary" disabled={task.busy}>Connect review service</Button>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </form>;
}

function Management({client,video,jump}:Props & {client:Publisher}) {
  const {store} = useApp();
  const task = useTask();
  const [links,replace] = useState<Link[]>();
  const [selected,select] = useState('');
  const [newLink,setNew] = useState(false);
  const [upload,setUpload] = useState<AbortController>();
  const filtered = links?.filter(link=>!video || video.id === link.source);
  const current = filtered?.find(link=>link.id === selected) ?? filtered?.[0];
  const refreshLink = useCallback((latest:Link)=>{
    replace(previous=>previous?.map(item=>item.id === latest.id ? latest : item));
  },[]);
  const load = async (signal:AbortSignal) => {
    const list = await client.list(signal);
    if (!signal.aborted) replace(list);
  };
  useEffect(()=>{ void task.run(({signal})=>load(signal)); },[client,task.run]);
  function change(action:'revoke'|'remove', link:Link) {
    if (!confirm(action === 'revoke' ?
      'Stop access through this link and its embed? Your feedback and viewing history will stay available.' :
      'Delete the hosted video, its feedback and all viewing history? This cannot be undone.')) return;
    void task.run(async ({signal})=>{
      await client[action](link.id,signal);
      await load(signal);
    });
  }
  return <>
    {new URL(client.origin).protocol === 'http:' && <Notice tone="hint">Only this computer can open local review links.</Notice>}
    {task.error && <Notice tone="danger">{task.error} <Button onClick={()=>void task.run(({signal})=>load(signal))}>Refresh links</Button></Notice>}
    {video && links && (newLink || !filtered?.length) ? <form className="ov-stack" onSubmit={event=>{
      event.preventDefault();
      if (task.busy) return;
      const form = new FormData(event.currentTarget);
      const stop = new AbortController();
      setUpload(stop);
      void task.run(async ({signal})=>{
        try {
          const link = await client.publish(store,video,form,AbortSignal.any([signal,stop.signal]));
          if (signal.aborted) return;
          replace(previous=>[link,...(previous ?? []).filter(item=>item.id !== link.id)]);
          select(link.id);
          setNew(false);
        } catch (error) {
          if (!stop.signal.aborted || !(error instanceof DOMException && error.name === 'AbortError')) throw error;
        } finally {
          if (!signal.aborted) setUpload(undefined);
        }
      });
    }}>
      <p>Upload “{video.title}” to {client.origin}. For example, protect a client review with a password and approve feedback before it appears.</p>
      <Field label="Video password (optional)" help="Leave blank for anyone with the link. Send the password separately.">
        <input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} />
      </Field>
      <Field label="Expiry in your local time (optional)"><input type="datetime-local" name="expires" /></Field>
      <Field label="Comments and reactions"><select name="comments" defaultValue="moderated">
        <option value="moderated">Approve before publishing</option><option value="open">Publish immediately</option><option value="off">Turn off</option>
      </select></Field>
      <Field label="Allow embedding on this website" help="Leave blank to prevent embedding."><input type="url" name="embed" placeholder="https://example.org" /></Field>
      {video.subtitles?.vtt && <label><input type="checkbox" name="captions" defaultChecked /> Include saved captions</label>}
      <label><input type="checkbox" name="download" /> Offer a download button</label>
      <label><input type="checkbox" required /> I can share the video and understand that viewers may keep a copy.</label>
      <p className="small muted">The service stores comments and playback activity. Deleting the local video does not remove a hosted copy. Revoke links under Exported Videos if permission changes.</p>
      {upload ? <div className="pg-row"><span role="status">Publishing video…</span><Button onClick={()=>upload.abort()}>Cancel upload</Button></div>
        : <Button type="submit" disabled={task.busy} variant="primary">Publish review link</Button>}
      {newLink && <Button disabled={task.busy} onClick={()=>setNew(false)}>Back to existing links</Button>}
    </form> : <>
      {!links ? <p role="status">Loading links…</p> : !current ? <p>No hosted links. Open a video and choose Share to publish one.</p> : <>
        <Field label="Review link"><select value={current.id} onChange={e=>select(e.target.value)}>
          {filtered?.map(link=><option key={link.id} value={link.id}>{link.title} · {new Date(link.created).toLocaleString()} · {linkState(link)}</option>)}
        </select></Field>
        <Detail key={current.id} client={client} link={current} jump={jump} refreshLink={refreshLink} />
        <div className="pg-row">
          {linkState(current) === 'live' && <Button disabled={task.busy} onClick={()=>change('revoke',current)}>Revoke link</Button>}
          <Button variant="danger" disabled={task.busy} onClick={()=>change('remove',current)}>Delete hosted copy</Button>
          <Button disabled={task.busy} onClick={()=>void task.run(({signal})=>load(signal))}>Refresh links</Button>
        </div>
      </>}
      {video && current && <Button disabled={task.busy} onClick={()=>setNew(true)}>Create another link</Button>}
    </>}
  </>;
}

function Detail({client,link,jump,refreshLink}:{client:Publisher;link:Link;jump?:Props['jump'];refreshLink:(link:Link)=>void}) {
  const {toast} = useApp();
  const [data,show] = useState<Report>();
  const [problem,error] = useState('');
  const [refresh,update] = useState(0);
  const [reply,write] = useState<{parent:string;id:string;text:string}>();
  const task = useTask();
  const href = client.origin+'/view/'+link.id;
  const state = linkState(link);
  useEffect(()=>{
    const controller = new AbortController();
    const signal = controller.signal;
    let handle:number;
    async function poll() {
      try {
        const details = await client.report(link.id,signal);
        if (!signal.aborted) {
          if (details.link?.id === link.id) refreshLink(details.link);
          show(details);
          write(previous=>previous && details.feedback.some(entry=>entry.id === previous.parent) ? previous : undefined);
          error('');
        }
      } catch (e) { if (!signal.aborted) error(messageOf(e)); }
      if (!signal.aborted) handle = window.setTimeout(poll,7000);
    }
    void poll();
    return ()=>{ controller.abort(); clearTimeout(handle); };
  },[client,link.id,link.state,refresh,refreshLink]);
  const moderate = (entry:Entry,status:'visible'|'hidden'|'delete') => {
    if (status === 'delete' && !confirm('Delete this feedback and its replies permanently?')) return;
    void task.run(async ({signal})=>{
      await client.moderate(link.id,entry,status,signal);
      update(i=>i+1);
    });
  };
  const stats = data?.stats;
  const comments = new Map(data?.feedback.map(entry=>[entry.id,entry] as const));
  return <>
    {state === 'unpublished' ? <Notice tone="warn">This upload was never published. Delete the incomplete copy and publish again.</Notice> :
      state === 'revoked' || state === 'expired' ? <p role="status">{state === 'revoked' ? 'Link revoked.' : 'Link expired.'}</p> : <>
        <div className="pg-row">
          <input aria-label="Published video URL" readOnly value={href} onFocus={e=>e.target.select()}/>
          <Button variant="primary" onClick={async()=>{
            try { await navigator.clipboard.writeText(href); toast('Review link copied'); }
            catch { toast('Select the address and copy it manually.'); }
          }}>Copy review link</Button>
          <a href={href} target="_blank" rel="noopener noreferrer">Open viewer</a>
        </div>
        <p>{link.locked ? 'Password protected' : 'Anyone with the link'} · {link.expires ? 'Expires '+new Date(link.expires).toLocaleString() : 'No expiry'}</p>
        {link.embed && <Field label={'Embed on '+link.embed}>
          <textarea readOnly onFocus={e=>e.target.select()} value={'<iframe title="Video review" src="'+href+'?embed=1" width="100%" height="620" loading="lazy" allowfullscreen></iframe>'}/>
        </Field>}
      </>}
    {problem && <Notice tone="danger">{problem} <Button onClick={()=>update(i=>i+1)}>Retry</Button></Notice>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    {data && stats && <>
      <h3>Viewing activity</h3>
      <div className="ov-totals">
        {[
          ['Viewer sessions',stats.visitors],['Plays',stats.plays],['Completed',stats.completed],
          ['Watch time',clock(stats.total)],['Average play',clock(stats.average)],['Average seen',Math.round(100*stats.fraction)+'%'],
          ['Download requests',stats.downloads],['Viewer link copies',stats.copies],
        ].map(([label,value])=><div key={label}><strong>{value}</strong><br/>{label}</div>)}
      </div>
      <p className="small muted">Sessions count player page loads with playback. Replays add time. Completion requires watching at least 95% of the video. Skipped sections do not count.</p>
      <div className="pg-row">
        <Button onClick={()=>update(i=>i+1)}>Refresh activity</Button>
        <Button onClick={()=>download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),fileName(link.title+' review','json'))}>Save activity and feedback</Button>
      </div>
      <h3>Viewer feedback · {data.feedback.length}</h3>
      <div className="ov-comments">{data.feedback.map(entry=><div className="ov-comment" key={entry.id}>
        <div className="pg-row">
          {jump ? <Button onClick={()=>jump(entry.time)}>{clock(entry.time)}</Button> : clock(entry.time)}
          <b>{entry.publisher ? 'You (publisher)' : entry.author}</b> · {entry.status}
        </div>
        {entry.reply && <p className="small muted">Reply to {comments.get(entry.reply)?.author} · {comments.get(entry.reply)?.text}</p>}
        <p>{entry.text}</p>
        <div className="pg-row">
          {state === 'live' && !entry.reply && !entry.reaction && entry.status === 'visible' &&
            <Button disabled={task.busy || !!reply} onClick={()=>write({parent:entry.id,id:crypto.randomUUID(),text:''})}>Reply</Button>}
          {entry.status !== 'visible' && <Button disabled={task.busy} onClick={()=>moderate(entry,'visible')}>Approve</Button>}
          {entry.status !== 'hidden' && <Button disabled={task.busy} onClick={()=>moderate(entry,'hidden')}>Hide</Button>}
          <Button disabled={task.busy} variant="danger" onClick={()=>moderate(entry,'delete')}>Delete feedback</Button>
        </div>
        {state === 'live' && reply?.parent === entry.id && <form className="ov-stack" onSubmit={event=>{
          event.preventDefault();
          if (task.busy || !reply.text.trim()) return;
          void task.run(async ({signal})=>{
            await client.reply(link.id,entry.id,{id:reply.id,text:reply.text},signal);
            if (signal.aborted) return;
            write(undefined);
            update(i=>i+1);
          });
        }}>
          <Field label={'Reply to '+entry.author} help="Everyone with the link can read your reply.">
            <textarea value={reply.text} rows={3} maxLength={1500} required disabled={task.busy}
              onChange={event=>write({...reply,text:event.target.value})}/>
          </Field>
          <div className="pg-row">
            <Button type="submit" variant="primary" disabled={task.busy || !reply.text.trim() || entry.status !== 'visible'}>Publish reply</Button>
            <Button disabled={task.busy} onClick={()=>write(undefined)}>Cancel</Button>
          </div>
        </form>}
      </div>)}</div>
    </>}
  </>;
}
