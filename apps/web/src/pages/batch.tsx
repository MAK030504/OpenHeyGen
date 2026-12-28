import { VoiceDialog } from './voices/dialog.tsx';
import { PlayVoice } from './voices/sample.tsx';
import type { VoiceChoice, Aspect } from '@openheygen/contracts';
import { Button, IconButton, Notice } from '@openheygen/ui-theme';
import { AudioLines, Copy, Ellipsis, Play, Plus, Smartphone, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppPage } from '../modules/frame.tsx';
import { go } from '../router.ts';
import { useApp, useCollection } from '../services.tsx';
import { Lying } from '../shell/icons.tsx';
import { queue, runBatch } from './batch/queue.ts';
import { usesMotion } from '@openheygen/studio-core';
import './batch/batch.css';
import { AvatarPhoto, ChooseAvatar } from './batch/choose.tsx';
import { draftProject } from './common/projects.ts';
import { parseScript } from './common/script-text.ts';
import { useTask } from './common/use-task.ts';
import { Drop, Item, Switch } from './creative/drop.tsx';

interface Script { id: string; text: string; avatars: string[] }
const newScript = (): Script => ({ id: crypto.randomUUID(), text: '', avatars: [] });
const SHAPES = [{ value: '9:16' as const, label: 'Portrait (9:16)', icon: Smartphone }, { value: '16:9' as const, label: 'Landscape (16:9)', icon: Lying }];
/** For generating here. A saved project takes any length. */
const LIMIT = 2000; const FIRST = 2;

export default function Batch() {
  const app = useApp(); const { store, toast } = app; const pending = queue.use(); const [status, progress] = useState(''); const avatars = useCollection('avatars'); const task = useTask();
  const [model, setModel] = useState<'lips' | 'body'>('lips'); const [name, setName] = useState(''); const [aspect, setAspect] = useState<Aspect>('9:16'); const [scripts, setScripts] = useState(() => [newScript()]); const [at, setAt] = useState(0); const [adding, setAdding] = useState(false);
  const [speaker,setSpeaker]=useState(''), [voices,setVoices]=useState<Record<string,VoiceChoice>>({});
  const assigned=(id:string)=>voices[id]??avatars?.find(a=>a.id===id)?.voice??null;
  const now = scripts[at]!; const change = (patch: Partial<Script>) => setScripts((all) => all.map((s, i) => (i === at ? { ...s, ...patch } : s)));
  const usable = avatars?.filter((a) => a.consent.attestedAt) ?? []; const total = scripts.reduce((n, s) => n + s.avatars.length, 0);
  // The first script starts with the avatars that are there already.
  const [filled, setFilled] = useState(false);
  useEffect(() => { if (!avatars || filled) return; setFilled(true); const first = usable.slice(0, FIRST).map((a) => a.id); setScripts((all) => all.map((s, i) => (i || s.avatars.length ? s : { ...s, avatars: first }))); }, [avatars]);
  const save = (generate=false) => task.run(async ({signal}) => {
    const filled = scripts.map((s, i) => ({ ...s, n: i + 1 })).filter((s) => s.text.trim() || s.avatars.length);
    if (!filled.length) throw new Error('Write a script and add an avatar to it first.');
    // Leaving one out would lose it, because only the projects are kept.
    const half = filled.find((s) => !s.text.trim() || !s.avatars.length);
    if (half) { setAt(half.n - 1); throw new Error(half.avatars.length ? `Script ${half.n} has an avatar but no text. Write it, or remove the avatar.` : `Script ${half.n} has no avatar. Add one, or delete its text.`); }
    const made = filled.flatMap((s) => s.avatars.map((id) => draftProject({ title: `${name.trim() || 'Batch'}: script ${s.n}, ${usable.find((a) => a.id === id)?.name ?? 'avatar'}`, aspect, scripts: parseScript(s.text), avatarId: id, voice:assigned(id) })));
    const face = app.bound('talking-photo');
    if (model === 'body') {
      if (generate && (!face || !usesMotion(face))) throw Error('Your animation source does not accept motion prompts. Choose Lip sync or change sources.');
      for (const p of made) for (const scene of p.scenes) scene.motionPrompt = 'Full body framing. Keep the subject in frame with natural posture and restrained hand gestures.';
    }
    if (generate) {
      if (filled.some(s => s.text.length > LIMIT)) throw Error('Keep each batch script under 2,001 characters.');
      progress('Checking costs and permissions');
      await runBatch({app,projects:made,signal,progress}); return;
    }
    for (const p of made) await store.projects.put(p);
    toast(`Saved ${made.length} ${made.length === 1 ? 'project' : 'projects'}. Nothing has been generated yet.`); go('projects');
  });
  // The button that was pressed goes away with its script, so the focus moves to the one that is open now.
  const tabs = useRef<HTMLDivElement>(null); const removed = useRef(false);
  useEffect(() => { if (removed.current) tabs.current?.querySelector<HTMLElement>('.bt-on > button')?.focus(); removed.current = false; }, [scripts]);
  const add = (s: Script) => { setScripts([...scripts, s]); setAt(scripts.length); };
  return <AppPage title="Batch mode" className="bt">
    <p className="bt-line">Make several videos in one go, each with a script, an avatar and a voice of its own.</p>
    <section className="bt-card bt-top"><label><b>Project Name</b><input placeholder="Give this batch a name.." maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div><b>Aspect Ratio</b><Switch label="Aspect Ratio" value={aspect} onChange={setAspect} options={SHAPES} /></div>
      <div><b>Avatar Model</b><Switch label="Avatar Model" className="bt-even" value={model} onChange={setModel} options={[{ value: 'lips', label: 'Lip sync' }, { value: 'body', label: 'Full body' }]} /></div></section>
    {model === 'body' && <p>Full body sends framing and gesture instructions to sources that accept motion prompts. Use a full-length portrait.</p>}
    <section className="bt-card bt-main">
      <div ref={tabs} className="bt-tabs">{scripts.map((s, i) => <div key={s.id} className={i === at ? 'bt-on' : ''}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}>Script {i + 1}</button><i title="Avatars in this script">{s.avatars.length}</i>
        <Drop label={`More for script ${i + 1}`} className="bt-dots" box panel="bt-menu" gap={4} width={162} trigger={<Ellipsis size={16} aria-hidden="true" />}>{(close) => <><Item icon={Copy} name="Duplicate" onClick={() => { close(); add({ ...s, id: crypto.randomUUID() }); }} />{scripts.length > 1 ? <Item icon={Trash2} name="Remove" onClick={() => { close(); removed.current = true; setScripts(scripts.filter((x) => x !== s)); setAt(at > i || at === scripts.length - 1 ? at - 1 : at); }} /> : null}</>}</Drop></div>)}
        <button type="button" className="bt-plus" aria-label="Add a script" title="Add a script" onClick={() => add(newScript())}><Plus size={16} aria-hidden="true" /></button></div>
      <div className="bt-body"><div><textarea aria-label={`Text of script ${at + 1}`} placeholder="Write or paste your script here. An empty line between two parts starts a new scene." value={now.text} onChange={(e) => change({ text: e.target.value })} /><small className={now.text.length > LIMIT ? 'bt-over' : ''}>Character Limit: <span>{now.text.length} /{LIMIT}</span></small></div>
        <ul>{now.avatars.map((id) => { const a = avatars?.find((x) => x.id === id); return <li key={id}><span className="bt-photo"><AvatarPhoto assetId={a?.photoAssetId} /></span><b>{a?.name ?? 'Avatar'}</b>
          <IconButton label={`Remove ${a?.name ?? 'avatar'}`} className="bt-remove" onClick={() => change({ avatars: now.avatars.filter((x) => x !== id) })}><X size={16} /></IconButton>
          <span className="bt-voice"><button type="button" title={assigned(id)?.name} aria-label={`Select a voice for ${a?.name}`} onClick={()=>setSpeaker(id)}><AudioLines size={14}/></button><PlayVoice voice={assigned(id)} onChoose={()=>setSpeaker(id)} label={`Play the voice of ${a?.name}`}/></span></li>; })}
          <li className="bt-add"><button type="button" onClick={() => setAdding(true)}><span className="bt-photo"><Plus size={20} aria-hidden="true" /></span><b>Add Avatar</b></button></li></ul></div>
    </section>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div className="bt-foot"><Button disabled={task.busy} onClick={() => void save()}>Save as projects</Button><button type="button" disabled={task.busy || !!pending.length} onClick={() => void save(true)} className="bt-go">Generate {total || ''} {total === 1 ? 'Video' : 'Videos'}</button></div>
    {task.busy && <div className="pg-row"><span role="status">{status}</span><Button onClick={task.cancel}>Stop batch</Button></div>}
    {!!pending.length && <section className="bt-card"><p>{pending.length} pending videos saved in Projects. Keep this tab open. Stopping cannot reverse charges already submitted.</p>
      {!task.busy && <div className="pg-row">
        <Button onClick={() => void task.run(({signal}) => runBatch({app,signal,progress}))}>Review and resume</Button>
        <Button onClick={() => { if (confirm('Forget the queue? Saved projects and exports stay in this browser.')) queue.set([]); }}>Clear queue</Button>
        <a href="#/projects">Review projects</a>
      </div>}</section>}
    <a href="#/videos">View exported videos</a>
    {speaker?<VoiceDialog open value={assigned(speaker)} onClose={()=>setSpeaker('')} onPick={v=>{setVoices({...voices,[speaker]:v});setSpeaker('');}}/>:null}
    <ChooseAvatar open={adding} onClose={() => setAdding(false)} avatars={usable} used={now.avatars} onPick={(id) => { change({ avatars: [...now.avatars, id] }); setAdding(false); }} />
  </AppPage>;
}
