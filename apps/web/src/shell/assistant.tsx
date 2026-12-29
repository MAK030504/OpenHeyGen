import { ArrowRight, ArrowUp, FileVideo, Film, History, MessageSquareText, Mic, Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Fuse from 'fuse.js';
import { browserWriter } from '@openheygen/providers';
import { features } from '../features.ts';
import { useApp, useCollection, useProjects } from '../services.tsx';
import { useRoute } from '../router.ts';
import { writeDraft } from '../pages/common/draft-text.ts';
import { draftProject, duplicateProject, openNew } from '../pages/common/projects.ts';
import { useTask } from '../pages/common/use-task.ts';
import { useFrame } from './frame.ts';
import { useT } from './language.ts';
import { Mark } from './mark.tsx';
import { useLinger } from './use-linger.ts';

const NAME = 'Vee';

function RecentActivity({ projects, leave }: { projects: ReturnType<typeof useProjects>; leave: () => void }) {
  const videos = useCollection('exports');
  const t = useT();
  if (!projects || !videos) return <p role="status">{t('Loading')}</p>;
  const rows = [
    ...projects.map(p => ({ href: '#/studio/' + encodeURIComponent(p.id), title: p.title, time: p.updatedAt, kind: 'Project', Icon: FileVideo })),
    ...videos.map(v => ({ href: '#/watch/' + encodeURIComponent(v.id), title: v.title, time: v.createdAt, kind: 'Export', Icon: Film })),
  ].sort((a,b) => b.time - a.time).slice(0, 10);
  return <section className="sh-answer sh-activity">
    <h2>{t('Recent activity')}</h2>
    {rows.length ? <ul>{rows.map(({href,title,time,kind,Icon}) =>
      <li key={href}><a href={href} onClick={leave}>
        <Icon size={18} aria-hidden="true" />
        <span>{title}<small>{t(kind)} · {new Date(time).toLocaleString(document.documentElement.lang)}</small></span>
      </a></li>
    )}</ul> : <p>{t('Your saved projects and exports will appear here.')}</p>}
  </section>;
}

export function Assistant({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT();
  const id = useId(); const panel = useRef<HTMLDivElement>(null); const box = useRef<HTMLInputElement>(null); const app = useApp(); const { openCreate } = useFrame();
  const [open, setOpen] = useState(false); const filled = useLinger(open, 200); const [activity, setActivity] = useState(false); const [text, setText] = useState('');
  const [question, ask] = useState(''); const [draft, answer] = useState<string>();
  const [clarify,followUp] = useState(false);
  const [listening,listen] = useState(false);
  const selected = app.bound('script');
  const task = useTask(); const autoOpen = useRoute().query.has('ask');
  const projects = useProjects();
  const latest = projects?.toSorted((a,b) => b.updatedAt-a.updatedAt)[0];
  const tall = /tall|portrait|vertical|9:16/i.test(question);
  const search = new Fuse(features.filter(f => f.listed), { keys: ['label', 'page'], threshold: 0.45 });
  const matches = [...new Set(question.toLowerCase().split(/[^a-z]+/).filter(v => v.length >= 4).flatMap(v => search.search(v, {limit: 2}).map(r => r.item)))].slice(0, 3);
  useEffect(() => { if (autoOpen) panel.current?.showPopover?.(); }, [autoOpen]);
  const speech = useRef<{abort():void} | null>(null);
  function stopSpeech() {
    const active = speech.current;
    speech.current = null;
    active?.abort();
    listen(false);
  }
  useEffect(() => () => { const active=speech.current; speech.current=null; active?.abort(); }, []);
  function speak() {
    if (speech.current) return stopSpeech();
    type Recognition = new () => {
      start():void; abort():void; onend:()=>void; onerror:()=>void;
      onresult:(e:{results:{transcript:string}[][]})=>void;
    };
    const browser = window as Window & { SpeechRecognition?: Recognition; webkitSpeechRecognition?: Recognition };
    const Voice = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Voice) return app.toast('Voice input is unavailable in this browser.');
    if (!confirm('Use your microphone? Your browser may send audio to its speech service.')) return;
    const failed = () => { stopSpeech(); app.toast('Speech input stopped. Type your question instead.'); };
    try {
      const mic = new Voice(); speech.current = mic;
      mic.onresult = e => {
        if (speech.current!==mic) return;
        const words = e.results[0]?.[0]?.transcript?.trim();
        if (words) setText(previous=>[previous.trim(),words].filter(Boolean).join(' ').slice(0,2000));
        stopSpeech();
        box.current?.focus();
      };
      mic.onerror = () => { if (speech.current===mic) failed(); };
      mic.onend = () => { if (speech.current===mic) { speech.current=null;listen(false); } };
      listen(true);
      mic.start();
    } catch { failed(); }
  }
  function makeDraft() {
    void task.run(async ({signal,onProgress})=>{
      const value = selected ? await writeDraft(app,question,signal,undefined,onProgress)
        : (await browserWriter.script!.write({instruction:question},{credentials:{},signal,onProgress})).scenes.join('\n\n');
      if (value && !signal.aborted) answer(value);
    });
  }
  function submit() {
    const value=text.trim();
    if (!value) return;
    stopSpeech(); task.cancel(); setActivity(false);
    ask(clarify ? question+'\n'+value : value);
    followUp(false); setText(''); answer(undefined);
  }
  const close = () => panel.current?.hidePopover(); const leave = () => { close(); onNavigate?.(); };
  const row = (label: string, href: string) => <li><a href={href} onClick={leave}><ArrowRight size={16} aria-hidden="true" />{label}</a></li>;
  return <><button type="button" className="sh-pill sh-ask" aria-label={`Ask ${NAME}`} aria-haspopup="dialog" aria-expanded={open} popoverTarget={id}><i>{open ? <X size={14} aria-hidden="true" /> : <Mark size={20} />}</i>
      <span aria-hidden="true">{open ? <b>Close {NAME}</b> : <><b>Ask {NAME}</b><b>Open {NAME}</b></>}</span></button>
    <div ref={panel} id={id} popover="auto" className="sh-vee" role="dialog" aria-label={NAME} onBeforeToggle={(e) => {
      const visible=e.newState==='open';
      setOpen(visible);
      if (!visible) {stopSpeech();task.cancel();}
    }} onToggle={(e) => { if (e.newState === 'open') box.current?.focus({ preventScroll: true }); }}>{filled ? <>
      <header><button type="button" className="icon-btn" aria-label="Start again" onClick={() => { stopSpeech(); setActivity(false); setText(''); ask(''); answer(undefined); followUp(false); task.cancel(); box.current?.focus(); }}><Plus size={18} aria-hidden="true" /></button>
        <div role="group" aria-label={t('Show')}><button type="button" aria-label="Chat" aria-pressed={!activity} onClick={() => setActivity(false)}><MessageSquareText size={16} aria-hidden="true" /></button><button type="button" disabled={task.busy} aria-label={t('Recent activity')} title={t('Recent activity')} aria-pressed={activity} onClick={() => {stopSpeech(); setActivity(true);}}><History size={16} aria-hidden="true" /></button></div>
        <button type="button" className="icon-btn" aria-label={`Close ${NAME}`} onClick={close}><X size={18} aria-hidden="true" /></button></header>
      {activity ? <RecentActivity projects={projects} leave={leave} /> : question ? <div className="sh-answer" aria-live="polite">
        <b>{question}</b>
        {tall && (latest ? <><p>I can make a separate 9:16 copy of “{latest.title}”. Check the framing in Studio before exporting.</p>
          <button className="btn" disabled={task.busy} onClick={() => void task.run(async () => {
            await openNew(app.store, {...duplicateProject(latest), aspect:'9:16'}); leave();
          })}>Create portrait copy</button></> : <p>Create a project before making a portrait copy.</p>)}
        <p>{matches.length ? 'Try these pages' : 'Start from a script or browse all tools.'}</p>
        <ul>{matches.length ? matches.map(m => <li key={m.page}><a href={'#/' + m.page} onClick={leave}>{m.label}</a></li>) : row('All apps', '#/apps')}</ul>
        {clarify ? <p role="status">Who is this for, and what should they do next? Send your details below.</p>
          : <button className="btn" disabled={task.busy} onClick={()=>{ followUp(true);box.current?.focus(); }}>Add details</button>}
        {task.error && <p role="alert">{task.error}</p>}
        {task.warning && <p role="alert">{task.warning}</p>}
        {task.busy ? <><p role="status">{task.progress?.note || 'Preparing the draft…'}</p><button className="btn" onClick={task.cancel}>Cancel</button></> : <>
          <small>{(selected?.adapter??browserWriter).manifest.dataSent}</small>
          {!selected && app.settings.sources.script && <a href="#/settings?stage=script" onClick={leave}>Finish setting up your chosen writer</a>}
          <button className="btn" onClick={makeDraft}>{selected?'Draft with script writer':'Draft locally · 367 MB'}</button>
        </>}
        {draft!==undefined && <label>Draft script<textarea rows={5} className="input" aria-label="Draft script" value={draft} onChange={e=>answer(e.target.value)} /></label>}
        <button className="btn" disabled={task.busy || !((draft??question).trim())} onClick={() => void task.run(async () => {
          await openNew(app.store,draftProject({scripts:(draft ?? question).trim().split(/\n\n+/), aspect:tall ? '9:16' : '16:9'})); leave();
        })}>Use as script</button>
      </div> : <><i><Mark size={72} /></i><h2>What are we making?</h2>
        <ul>{row('What can I make here?', '#/apps')}<li><button type="button" aria-haspopup="dialog" onClick={() => { leave(); openCreate(); }}><ArrowRight size={16} aria-hidden="true" />Create my first video</button></li>{row('Create my avatar', '#/avatars?new=1')}{row('Set up AI sources', '#/settings')}</ul></>}
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}><input ref={box} aria-label={`Ask ${NAME}`} maxLength={2000} placeholder={clarify?'Audience and next step':'What do you need?'} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="icon-btn" aria-label={listening?'Stop listening':'Speak'} aria-pressed={listening} onClick={speak}><Mic size={16} aria-hidden="true" /></button><button type="submit" className="icon-btn sh-send" aria-label="Send" disabled={!text.trim()}><ArrowUp size={16} aria-hidden="true" /></button></form></> : null}
    </div></>;
}
