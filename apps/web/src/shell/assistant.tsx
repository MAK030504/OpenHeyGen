import { ArrowRight, ArrowUp, Bell, MessageSquareText, Mic, Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Fuse from 'fuse.js';
import { features } from '../features.ts';
import { useApp, useProjects } from '../services.tsx';
import { useRoute } from '../router.ts';
import { writeDraft } from '../pages/common/draft-text.ts';
import { draftProject, duplicateProject, openNew } from '../pages/common/projects.ts';
import { useTask } from '../pages/common/use-task.ts';
import { useFrame } from './frame.ts';
import { Mark } from './mark.tsx';
import { useLinger } from './use-linger.ts';

const NAME = 'Vee';

export function Assistant({ onNavigate }: { onNavigate?: () => void }) {
  const id = useId(); const panel = useRef<HTMLDivElement>(null); const box = useRef<HTMLInputElement>(null); const app = useApp(); const { openCreate } = useFrame();
  const [open, setOpen] = useState(false); const filled = useLinger(open, 200); const [news, setNews] = useState(false); const [text, setText] = useState('');
  const [question, ask] = useState(''); const [draft, answer] = useState('');
  const task = useTask(); const autoOpen = useRoute().query.has('ask');
  const latest = useProjects()?.filter(p => !p.trashedAt).sort((a,b) => b.updatedAt-a.updatedAt)[0];
  const tall = /tall|portrait|vertical|9:16/i.test(question);
  const search = new Fuse(features.filter(f => f.listed), { keys: ['label', 'page'], threshold: 0.45 });
  const matches = [...new Set(question.toLowerCase().split(/[^a-z]+/).filter(v => v.length >= 4).flatMap(v => search.search(v, {limit: 2}).map(r => r.item)))].slice(0, 3);
  useEffect(() => { if (autoOpen) panel.current?.showPopover?.(); }, [autoOpen]);
  const speech = useRef<{abort():void} | null>(null);
  useEffect(() => { if (!open) speech.current?.abort(); return () => speech.current?.abort(); }, [open]);
  function speak() {
    type Recognition = new () => { start(): void; abort():void; onresult: (e: {results:{transcript:string}[][]}) => void; onerror: () => void };
    const browser = window as Window & { SpeechRecognition?: Recognition; webkitSpeechRecognition?: Recognition };
    const Voice = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Voice) return app.toast('Voice input is unavailable in this browser.');
    if (!confirm('Use your microphone? Your browser may send audio to its speech service.')) return;
    speech.current?.abort(); const mic = new Voice(); speech.current = mic;
    mic.onresult = e => setText(e.results[0]?.[0]?.transcript?.slice(0,2000) ?? '');
    mic.onerror = () => app.toast('Speech input stopped. Type your question instead.');
    mic.start();
  }
  const close = () => panel.current?.hidePopover(); const leave = () => { close(); onNavigate?.(); };
  const row = (label: string, href: string) => <li><a href={href} onClick={leave}><ArrowRight size={16} aria-hidden="true" />{label}</a></li>;
  return <><button type="button" className="sh-pill sh-ask" aria-label={`Ask ${NAME}`} aria-haspopup="dialog" aria-expanded={open} popoverTarget={id}><i>{open ? <X size={14} aria-hidden="true" /> : <Mark size={20} />}</i>
      <span aria-hidden="true">{open ? <b>Close {NAME}</b> : <><b>Ask {NAME}</b><b>Open {NAME}</b></>}</span></button>
    <div ref={panel} id={id} popover="auto" className="sh-vee" role="dialog" aria-label={NAME} onBeforeToggle={(e) => setOpen(e.newState === 'open')} onToggle={(e) => { if (e.newState === 'open') box.current?.focus({ preventScroll: true }); }}>{filled ? <>
      <header><button type="button" className="icon-btn" aria-label="Start again" onClick={() => { setNews(false); setText(''); ask(''); answer(''); task.cancel(); box.current?.focus(); }}><Plus size={18} aria-hidden="true" /></button>
        <div role="group" aria-label="Show"><button type="button" aria-label="Chat" aria-pressed={!news} onClick={() => setNews(false)}><MessageSquareText size={16} aria-hidden="true" /></button><button type="button" aria-label="News" aria-pressed={news} onClick={() => setNews(true)}><Bell size={16} aria-hidden="true" /></button></div>
        <button type="button" className="icon-btn" aria-label={`Close ${NAME}`} onClick={close}><X size={18} aria-hidden="true" /></button></header>
      {news ? <h2>Nothing new</h2> : question ? <div className="sh-answer" aria-live="polite">
        <b>{question}</b>
        {tall && (latest ? <><p>I can make a separate 9:16 copy of “{latest.title}”. Check the framing in Studio before exporting.</p>
          <button className="btn" disabled={task.busy} onClick={() => void task.run(async () => {
            await openNew(app.store, {...duplicateProject(latest), aspect:'9:16'}); leave();
          })}>Create portrait copy</button></> : <p>Create a project before making a portrait copy.</p>)}
        <p>{matches.length ? 'Try these pages' : 'Start from a script or browse all tools.'}</p>
        <ul>{matches.length ? matches.map(m => <li key={m.page}><a href={'#/' + m.page} onClick={leave}>{m.label}</a></li>) : row('All apps', '#/apps')}</ul>
        {task.error && <p role="alert">{task.error}</p>}
        {task.busy ? <button className="btn" onClick={task.cancel}>Cancel</button> : <button className="btn" onClick={() => void task.run(async ({signal}) => {
          const value = await writeDraft(app,question,signal); if (value) answer(value);
        })}>Draft with script writer</button>}
        {draft && <p>{draft}</p>}
        <button className="btn" disabled={task.busy} onClick={() => void task.run(async () => {
          await openNew(app.store,draftProject({scripts:(draft || question).split(/\n\n+/), aspect:tall ? '9:16' : '16:9'})); leave();
        })}>Use as script</button>
      </div> : <><i><Mark size={72} /></i><h2>What are we making?</h2>
        <ul>{row('What can I make here?', '#/apps')}<li><button type="button" aria-haspopup="dialog" onClick={() => { leave(); openCreate(); }}><ArrowRight size={16} aria-hidden="true" />Create my first video</button></li>{row('Create my avatar', '#/avatars?new=1')}{row('Set up AI sources', '#/settings')}</ul></>}
      <form onSubmit={(e) => { e.preventDefault(); task.cancel(); setNews(false); ask(text.trim()); setText(''); answer(''); }}><input ref={box} aria-label={`Ask ${NAME}`} maxLength={2000} placeholder="What do you need?" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="icon-btn" aria-label="Speak" onClick={speak}><Mic size={16} aria-hidden="true" /></button><button type="submit" className="icon-btn sh-send" aria-label="Send" disabled={!text.trim()}><ArrowUp size={16} aria-hidden="true" /></button></form></> : null}
    </div></>;
}
