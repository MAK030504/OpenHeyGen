import type { Aspect } from '@openheygen/contracts';
import { Notice } from '@openheygen/ui-theme';
import { ArrowUp, ChevronDown, Gem, Hourglass, KeyRound, PenLine, Smartphone, Sparkles, Zap } from 'lucide-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import type { Settings } from '../../settings.ts';
import { Lying } from '../../shell/icons.tsx';
import { MotionShot } from '../avatars/looks.tsx';
import { openWithFiles, useAttachments } from '../common/attachments.tsx';
import { parseScript, titleFrom } from '../common/script-text.ts';
import { DataNote, sourceState } from '../common/sources.tsx';
import { ASPECTS } from '../common/ui.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { Pick, Row } from '../home/pick.tsx';
import { AvatarTiles, AvatarWindows, type AvatarWindow } from './pick.tsx';

const SHORTEST = 15; const LONGEST = 180;
const inWords = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`);
/** Portrait comes first here, and the two long shapes are drawn as a phone. */
const SHAPES = [...ASPECTS].sort((a, b) => Number(b.value === '9:16') - Number(a.value === '9:16')).map((a) => ({ ...a, icon: a.value === '9:16' ? Smartphone : a.value === '16:9' ? Lying : a.icon }));
const RESOLUTIONS: Array<Settings['resolution']> = ['480p', '720p'];
/** Script or idea in, project out. */
export function Composer() {
  const app = useApp(); const [shot,setShot]=useState(false); const { store, settings } = app; const avatars = useCollection('avatars'); const id = useId();
  // The newest avatar is filled in until the person picks another one, or none.
  const [text, setText] = useState(''); const [picked, setPicked] = useState<string | null>();
  const [seconds, setSeconds] = useState(0); const [aspect, setAspect] = useState<Aspect>('16:9'); const [write, setWrite] = useState(true); const [open, setOpen] = useState<AvatarWindow | null>(null);
  const task = useTask();
  const attachments = useAttachments(task.busy, () => setWrite(false));
  const usable = avatars?.filter((a) => a.consent.attestedAt) ?? [];
  const avatar = (picked === undefined ? [...usable].sort((a, b) => b.createdAt - a.createdAt)[0] : usable.find((a) => a.id === picked)) ?? null;
  const writer = app.bound('script'); const state = sourceState(app, 'script'); const drafting = writer !== null && write; const empty = !text.trim() && !attachments.attached;
  const face = app.bound('talking-photo')?.adapter; const still = !face || face.manifest.location === 'browser';
  const start = () => task.run(async (ctx) => {
    const begin = (scripts: string[]) => openWithFiles(store, {
      title: text.trim() ? titleFrom(text) : undefined, aspect, avatarId: avatar?.id ?? null, voice: avatar?.voice, scripts,
    }, attachments.files, ctx.signal);
    const stage = writer?.adapter.script;
    if (!drafting || !stage) return begin(parseScript(text));
    const { scenes } = await stage.write({ instruction: text.trim(), ...(seconds ? { targetSeconds: seconds } : {}) }, { credentials: writer.credentials, ...ctx });
    const scripts = scenes.map((s) => s.trim()).filter(Boolean);
    if (!scripts.length) throw new Error('No scenes came back. Add more detail, then try again.');
    // Leaving or cancelling must not open the studio later.
    if (!ctx.signal.aborted) await begin(scripts);
  });
  const shape = SHAPES.find((a) => a.value === aspect)!;
  const [InfoIcon, info, action] = state.kind === 'none' ? [Sparkles, write ? 'Enhancing needs a script source' : 'Your words are used as written', 'Set Up'] : state.kind === 'incomplete' ? [KeyRound, `${state.provider.manifest.name} needs its key`, 'Add Key']
    : drafting ? [Sparkles, `${state.provider.manifest.name} writes the draft`, 'Change'] : [PenLine, 'Your words are used as written', 'Sources'];
  return <>
    <form className="av-card" onSubmit={(e) => { e.preventDefault(); if (!empty && !attachments.busy) void start(); }}>
      <label className="av-label" htmlFor={id}>{drafting ? 'Describe the video' : 'Write what to say'}</label>
      <textarea id={id} rows={1} maxLength={20_000} value={text} onChange={(e) => setText(e.target.value)} placeholder={drafting ? 'e.g., A short and friendly welcome for new people, with one clear next step...' : 'e.g., Welcome to our new team! A blank line starts the next scene of your video...'}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      {attachments.picker}
      <AvatarTiles onMedia={attachments.choose} chosen={avatar} onOpen={setOpen} onRemove={() => setPicked(null)} />
      <label className="av-switch"><input type="checkbox" role="switch" checked={write} disabled={attachments.attached} aria-describedby={`${id}-info`} onChange={(e) => setWrite(e.target.checked)} />Enhance prompt</label>
      <div className="av-bar"><div className="av-options">
        <Pick label={`Video shape: ${shape.name}`} className="av-choice" width={128} place="above" trigger={<Trigger icon={<shape.icon size={18} aria-hidden="true" />} />}>{(close) => SHAPES.map(({ value, name, icon: Icon }) => <Row key={value} icon={<Icon size={16} aria-hidden="true" />} title={name} on={value === aspect} onClick={() => { setAspect(value); close(); }} />)}</Pick>
        <Pick label={`Animation resolution: ${settings.resolution}`} className="av-choice av-res" width={128} place="above" trigger={<Trigger text={settings.resolution} />}>{(close) => RESOLUTIONS.map((r) => <Row key={r} title={r} on={r === settings.resolution} hint={still ? 'Only for faces that move' : undefined} disabled={face?.talkingPhoto?.resolutions.includes(r) === false} onClick={() => { app.updateSettings({ resolution: r }); close(); }} />)}</Pick>
        <Pick label="Kind of shot: fast" className="av-choice av-fast" width={272} place="above" trigger={<Trigger icon={<Zap size={16} aria-hidden="true" />} text="Fast" />}>{(close) => <>
          <Row icon={<Zap size={16} aria-hidden="true" />} title="Fast" text="Speaks to the camera, quick" on onClick={close} /><Row icon={<Gem size={16} aria-hidden="true" />} title="Motion shot" text="Animate the selected avatar from a description" onClick={() => { close(); setShot(true); }} /></>}</Pick>
        <Pick label={`Length: ${drafting && seconds ? inWords(seconds) : 'auto'}`} className="av-choice av-long" width={242} place="over" look="av-length" trigger={<Trigger icon={<Hourglass size={16} aria-hidden="true" />} text={drafting && seconds ? inWords(seconds) : 'Auto'} />}>{() => <Length value={drafting ? seconds : 0} locked={!drafting} onChange={setSeconds} />}</Pick>
      </div>
      <div className="av-send">
        {task.busy ? <div className="av-info"><span role="status">{progressText(task.progress, drafting ? 'Writing your scenes...' : 'Opening the studio...')}</span><button type="button" onClick={task.cancel}>Cancel</button></div>
          : <div className="av-info"><InfoIcon size={16} aria-hidden="true" /><span id={`${id}-info`}>{info}</span><a href="#/settings?stage=script">{action}</a></div>}
        <span data-tip={empty ? 'Add some words or a file first' : undefined}><button type="submit" className="av-go" disabled={empty || attachments.busy}><b>Generate</b><ArrowUp size={16} aria-hidden="true" /></button></span></div></div>
    </form>
    {shot&&<MotionShot avatar={avatar} aspect={aspect} script={text} close={()=>setShot(false)}/>}
    <AvatarWindows avatars={avatars} chosen={avatar} open={open} onOpen={setOpen} onPick={setPicked} />
    <p className="av-help"><span>Need pictures or clips?</span><a href="#/creative">Go to Creative Studio</a></p>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {drafting ? <DataNote stage="script" /> : null}
  </>;
}
const Trigger = ({ icon, text }: { icon?: ReactNode; text?: string }) => <>{icon}{text ? <span>{text}</span> : null}<ChevronDown size={14} aria-hidden="true" /></>;
/** Only a source that writes the words can aim for a length. Words used as written take as long as they take. */
function Length({ value, locked, onChange }: { value: number; locked: boolean; onChange: (seconds: number) => void }) {
  const at = `${((value - SHORTEST) / (LONGEST - SHORTEST)) * 100}%`;
  return <><b>Video length</b><div className="av-two" role="group" aria-label="Video length"><button type="button" aria-pressed={!value} onClick={() => onChange(0)}><Sparkles size={14} aria-hidden="true" />Auto</button><button type="button" aria-pressed={value > 0} disabled={locked} onClick={() => onChange(value || 30)}>Custom</button></div>
    {value ? <label><input type="range" aria-label="Seconds" aria-valuetext={inWords(value)} min={SHORTEST} max={LONGEST} step={5} value={value} style={{ '--at': at } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} /><small>{inWords(SHORTEST)}</small><small>{inWords(LONGEST)}</small></label>
      : <p>{locked ? 'As long as your words take. To choose, set up a script source.' : 'The writer picks a length that fits what you want to say.'}</p>}</>;
}
