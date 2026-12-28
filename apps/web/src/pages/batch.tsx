import type { Aspect, VoiceChoice } from '@openheygen/contracts';
import { BRAND, Button, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { AudioLines, ChevronLeft, Pause, Play, Plus, RectangleHorizontal, RectangleVertical, Trash2, UserRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import '../modules/frame.css';
import { go } from '../router.ts';
import { useApp, useAssetUrl, useCollection } from '../services.tsx';
import { StubBanner, StubButton } from '../stubs/ui.tsx';
import './batch/batch.css';
import { money } from './common/format.ts';
import { draftProject } from './common/projects.ts';
import { parseScript } from './common/script-text.ts';
import { DataNote } from './common/sources.tsx';
import { useTask } from './common/use-task.ts';
import { VoiceDialog } from './voices/dialog.tsx';
import { SAMPLE, usePreview } from './voices/preview.ts';

interface Script { id: string; text: string; avatars: string[] }
const newScript = (): Script => ({ id: crypto.randomUUID(), text: '', avatars: [] });
const SHAPES = [{ value: '9:16' as const, label: 'Portrait (9:16)', Icon: RectangleVertical }, { value: '16:9' as const, label: 'Landscape (16:9)', Icon: RectangleHorizontal }];
const videos = (n: number) => `${n} ${n === 1 ? 'video' : 'videos'}`;

function Photo({ assetId }: { assetId: string | undefined }) { const url = useAssetUrl(assetId); return url ? <img src={url} alt="" /> : <UserRound size={20} aria-hidden="true" />; }

export default function Batch() {
  const { store, toast, bound } = useApp(); const avatars = useCollection('avatars'); const task = useTask();
  const [name, setName] = useState(''); const [aspect, setAspect] = useState<Aspect>('9:16'); const [scripts, setScripts] = useState(() => [newScript()]); const [at, setAt] = useState(0); const [adding, setAdding] = useState(false);
  // One voice for each avatar, the same in every script of the batch.
  const [voices, setVoices] = useState<Record<string, VoiceChoice>>({}); const [choosing, setChoosing] = useState<string | null>(null); const preview = usePreview();
  const source = bound('voice'); const sampleKey = (v: VoiceChoice) => `${v.providerId}:${v.voiceId}`;
  const paid = Object.values(voices).filter((v) => v.providerId === source?.adapter.manifest.id).map((v) => source?.adapter.voice?.estimate({ text: SAMPLE, voiceId: v.voiceId, speed: 1 })).find((cost) => cost && cost.usd !== 0);
  const hear = (v: VoiceChoice) => void preview.toggle(sampleKey(v), async (ctx) => {
    const stage = source?.adapter.voice;
    if (!source || !stage || source.adapter.manifest.id !== v.providerId) throw new Error(`The source of ${v.name} is not set up. Choose the voice again.`);
    const listed = (await stage.listVoices({ credentials: source.credentials, ...ctx })).find((x) => x.id === v.voiceId);
    return listed?.previewUrl ?? (await stage.speak({ text: SAMPLE, voiceId: v.voiceId, speed: 1 }, { credentials: source.credentials, ...ctx })).audio;
  });
  // The voice list has its own player, so the sample here stops first.
  const choose = (id: string) => { preview.stop(); setChoosing(id); };
  useEffect(() => { document.title = `Batch mode - ${BRAND.name}`; }, []);
  const now = scripts[at]!; useEffect(() => preview.stop(), [now.id]); // Another script shows other stop buttons.
  const change = (patch: Partial<Script>) => setScripts((all) => all.map((s, i) => (i === at ? { ...s, ...patch } : s)));
  const usable = avatars?.filter((a) => a.consent.attestedAt) ?? []; const total = scripts.reduce((n, s) => n + s.avatars.length, 0);
  const save = () => task.run(async () => {
    const filled = scripts.map((s, i) => ({ ...s, n: i + 1 })).filter((s) => s.text.trim() || s.avatars.length);
    if (!filled.length) throw new Error('Write a script and add an avatar to it first.');
    // Leaving one out would lose it, because only the projects are kept.
    const half = filled.find((s) => !s.text.trim() || !s.avatars.length);
    if (half) { setAt(half.n - 1); throw new Error(half.avatars.length ? `Script ${half.n} has an avatar but no text. Write it, or remove the avatar.` : `Script ${half.n} has no avatar. Add one, or delete its text.`); }
    const made = filled.flatMap((s) => s.avatars.map((id) => draftProject({ title: `${name.trim() || 'Batch'}: script ${s.n}, ${usable.find((a) => a.id === id)?.name ?? 'avatar'}`, aspect, scripts: parseScript(s.text), avatarId: id, voice: voices[id] ?? null })));
    for (const p of made) await store.projects.put(p);
    toast(`Saved ${made.length} ${made.length === 1 ? 'project' : 'projects'}. Nothing has been generated yet.`); go('projects');
  });
  return <><div className="af bt">
    <header><a className="icon-btn" href="#/apps" aria-label="Back to apps" title="Back to apps"><ChevronLeft size={16} aria-hidden="true" /></a><div><h1>Batch mode</h1><p>Several videos at once, with a different script or avatar in each.</p></div></header>
    <section className="bt-card bt-top"><label><b>Project name</b><input className="input" placeholder="Name this batch" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div><b>Video shape</b><div className="bt-shape" role="group" aria-label="Video shape">{SHAPES.map(({ value, label, Icon }) => <button key={value} type="button" aria-pressed={aspect === value} onClick={() => setAspect(value)}><Icon size={16} aria-hidden="true" />{label}</button>)}</div></div></section>
    <section className="bt-card bt-main">
      <div className="bt-tabs">{scripts.map((s, i) => <div key={s.id} className={i === at ? 'bt-on' : ''}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}>Script {i + 1}<i aria-label={videos(s.avatars.length)}>{s.avatars.length}</i></button>
        {i === at && scripts.length > 1 ? <IconButton label={`Remove script ${i + 1}`} onClick={() => { setScripts(scripts.filter((x) => x !== s)); setAt(Math.max(0, i - 1)); }}><Trash2 size={14} /></IconButton> : null}</div>)}
        <button type="button" className="bt-plus" aria-label="Add a script" title="Add a script" onClick={() => { setScripts([...scripts, newScript()]); setAt(scripts.length); }}><Plus size={16} aria-hidden="true" /></button></div>
      <div className="bt-body"><div><textarea aria-label={`Text of script ${at + 1}`} placeholder="Write or paste your script here. An empty line starts a new scene." value={now.text} onChange={(e) => change({ text: e.target.value })} /><small>{now.text.length} {now.text.length === 1 ? 'character' : 'characters'}</small></div>
        <ul>{now.avatars.map((id) => { const a = avatars?.find((x) => x.id === id); const who = a?.name ?? 'the avatar'; const v = voices[id]; const playing = !!v && preview.playing === sampleKey(v); const busy = !!v && preview.loading === sampleKey(v); const listen = `${playing ? 'Stop' : 'Hear'} the voice of ${who}`; return <li key={id}><span className="bt-photo"><Photo assetId={a?.photoAssetId} /></span><span className="bt-who"><b>{a?.name ?? 'Avatar'}</b>{v ? <small title={v.name}>{v.name}</small> : null}</span>
          <IconButton label={`Remove ${a?.name ?? 'avatar'}`} className="bt-remove" onClick={() => { preview.stop(); change({ avatars: now.avatars.filter((x) => x !== id) }); }}><X size={16} /></IconButton>
          <IconButton label={listen} title={v ? listen : 'Choose a voice first'} disabled={!v} aria-busy={busy} onClick={() => { if (v) hear(v); }}>{playing ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : busy ? <i className="pg-spin" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}</IconButton>
          <IconButton label={v ? `Choose a voice for ${who}, now ${v.name}` : `Choose a voice for ${who}`} onClick={() => choose(id)}><AudioLines size={16} aria-hidden="true" /></IconButton></li>; })}
          <li className="bt-add"><button type="button" onClick={() => setAdding(true)}><span className="bt-photo"><Plus size={18} aria-hidden="true" /></span><b>Add avatar</b></button></li></ul></div>
    </section>
    {paid ? <div className="bt-note"><p>A voice with no ready-made preview needs a new sample. Cost per sample: {money(paid).replace(/\.$/, '')}.</p><DataNote stage="voice" /></div> : null}
    {preview.error ? <Notice tone="danger">{preview.error}</Notice> : null}
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div className="bt-foot"><Button disabled={task.busy} onClick={() => void save()}>Save as projects</Button><StubButton stub="batch-run" className="btn btn-primary">Generate {total ? videos(total) : 'videos'}</StubButton></div>
    <StubBanner stub="batch-run" />
    <Modal title="Add avatar" open={adding} onClose={() => setAdding(false)} width={420}>
      {usable.length ? <ul className="bt-pick">{usable.map((a) => <li key={a.id}><button type="button" disabled={now.avatars.includes(a.id)} onClick={() => { change({ avatars: [...now.avatars, a.id] }); setAdding(false); }}><span className="bt-photo"><Photo assetId={a.photoAssetId} /></span><b>{a.name}</b>{now.avatars.includes(a.id) ? <small>Added</small> : null}</button></li>)}</ul>
        : <><p className="muted">You have no avatar that is ready to use yet.</p><a className="btn btn-primary" href="#/avatars?new=1">Create an avatar</a></>}</Modal>
  </div>
    {/* Outside .bt, whose list rules would change the spacing of the voices. */}
    <VoiceDialog open={choosing !== null} value={(choosing && voices[choosing]) || null} onClose={() => setChoosing(null)} onPick={(v) => { if (choosing) setVoices({ ...voices, [choosing]: v }); setChoosing(null); }} /></>;
}
