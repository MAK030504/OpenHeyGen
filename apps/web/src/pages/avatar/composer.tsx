import type { Aspect, AvatarLayout, VoiceChoice } from '@openheygen/contracts';
import { checkPermission, hasConsent, usesMotion } from '@openheygen/studio-core';
import { Notice } from '@openheygen/ui-theme';
import { ArrowUp, ChevronDown, Gem, Hourglass, KeyRound, PenLine, Smartphone, Sparkles, Zap } from 'lucide-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import type { Settings } from '../../settings.ts';
import { Lying } from '../../shell/icons.tsx';
import { illustration } from '../avatars/illustration.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { VoiceDialog } from '../voices/dialog.tsx';
import { Starters } from './starters.tsx';
import { useNarration } from './narration.tsx';
import { Movement } from './movement.tsx';
import { MotionShot } from '../avatars/looks.tsx';
import { openWithFiles, useAttachments } from '../common/attachments.tsx';
import { parseScript, titleFrom } from '../common/script-text.ts';
import { DataNote, sourceState, voiceChoice } from '../common/sources.tsx';
import { ASPECTS } from '../common/ui.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { Pick, Row } from '../home/pick.tsx';
import { AvatarTiles, AvatarWindows, type AvatarWindow } from './pick.tsx';

const initial={text:'',captions:'',aspect:'16:9' as Aspect};
const initialMotion = { prompt: '', presenter: '', removed: false };
const SHORTEST = 15; const LONGEST = 180;
const inWords = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`);
/** Portrait comes first here, and the two long shapes are drawn as a phone. */
const SHAPES = [...ASPECTS].sort((a, b) => Number(b.value === '9:16') - Number(a.value === '9:16')).map((a) => ({ ...a, icon: a.value === '9:16' ? Smartphone : a.value === '16:9' ? Lying : a.icon }));
const RESOLUTIONS: Array<Settings['resolution']> = ['480p', '720p'];
/** Script or idea in, project out. */
export function Composer() {
  const app = useApp(); const [shot,setShot]=useState(false); const { store, settings } = app; const avatars = useCollection('avatars'); const id = useId();
  // The newest avatar is filled in until the person picks another one, or none.
  const {draft:{text,captions,aspect},patch,clear}=useTabDraft('avatar',initial,
    d=>d.text.length<=20000 && d.captions.length<=20000 && SHAPES.some(s=>s.value===d.aspect));
  const motion = useTabDraft('avatar-motion', initialMotion, d => d.prompt.length <= 500);
  const picked = motion.draft.removed ? null : motion.draft.presenter || undefined;
  const setPicked = (presenter: string | null) => motion.patch({ presenter: presenter ?? '', removed: presenter === null });
  const [audio,setAudio]=useState(false);
  const [animation,movement]=useState<AvatarLayout['speechMotion']|'off'>('gentle');
  const [choosing,chooseVoice]=useState(false);
  const [speaker,selectSpeaker]=useState<VoiceChoice>();
  const [seconds, setSeconds] = useState(0); const [write, setWrite] = useState(false); const [open, setOpen] = useState<AvatarWindow | null>(null);
  const task = useTask();
  const narration=useNarration(task.busy);
  const attachments = useAttachments(task.busy, () => { setAudio(false); setWrite(false); });
  const usable = avatars?.filter(hasConsent) ?? [];
  const avatar = (picked === undefined ? [...usable].sort((a, b) => b.createdAt - a.createdAt)[0] : usable.find((a) => a.id === picked)) ?? null;
  const illustrated=avatar?illustration(avatar):undefined;
  const speech=app.bound('voice')?.adapter;
  const defaultVoice=speech?.manifest.location==='browser' ? speech.voice?.defaultVoice : undefined;
  const voice=speaker ?? avatar?.voice ?? (speech && defaultVoice ? voiceChoice(speech.manifest.id,defaultVoice) : null);
  const writer = app.bound('script'); const state = sourceState(app, 'script');
  const drafting = !audio && writer !== null && write;
  const empty = audio ? !narration.ready : !text.trim() && !attachments.attached;
  const animator = sourceState(app, 'talking-photo');
  const face = animator.kind === 'none' ? undefined : animator.provider;
  // Keep directions editable during setup. Studio checks readiness again before each take.
  const directions = !!face && usesMotion({ adapter: face, credentials: app.credentialsFor(face.manifest.id) });
  const needsSetup = animator.kind !== 'ready';
  const start = () => task.run(async (ctx) => {
    if (picked && !avatar) throw Error('The chosen presenter is missing or permission changed. Choose another presenter first.');
    const begin = async(scripts: string[]) => {
      if (avatar) await checkPermission(store, avatar).catch(() => {
        throw Error('The presenter or permission changed. Review permission in Avatars and choose the presenter again.');
      });
      const recording=audio ? await narration.save(ctx.signal) : undefined;
      try {
        if (recording) {
          const saved = await store.assets.get(recording.id);
          if (!saved) throw Error('The recording was removed. Choose another recording.');
          await checkPermission(store, saved);
        }
        ctx.signal.throwIfAborted();
        await openWithFiles(store, {
          title: audio ? titleFrom(captions.trim() || narration.name || 'Recording') : text.trim() ? titleFrom(text) : undefined,
          aspect, avatarId: avatar?.id ?? null, voice: audio?null:voice, scripts,
        }, audio?[]:attachments.files, ctx.signal, project=>{
          for(const scene of project.scenes) {
            if(illustrated && face?.manifest.location === 'browser' && animation!=='off')scene.layout.speechMotion=animation;
            if(directions)scene.motionPrompt=motion.draft.prompt.trim();
            if(recording)scene.audioAssetId=recording.id;
          }
        });
        clear(); motion.clear();
      } catch(error) {await recording?.discard(); throw error;}
    };
    if (audio) return begin([captions.trim()]);
    const stage = writer?.adapter.script;
    if (!drafting || !stage) return begin(parseScript(text));
    if (writer.adapter.manifest.location==='remote' && !window.confirm('Send the description to '+writer.adapter.manifest.name+'? Your account may be charged.')) return;
    const { scenes } = await stage.write({ instruction: text.trim(), ...(seconds ? { targetSeconds: seconds } : {}) }, { credentials: writer.credentials, ...ctx });
    const scripts = scenes.map((s) => s.trim()).filter(Boolean);
    if (!scripts.length) throw new Error('No scenes came back. Add more detail, then try again.');
    if (!ctx.signal.aborted) await begin(scripts);
  });
  const shape = SHAPES.find((a) => a.value === aspect)!;
  const [InfoIcon, info, action] = state.kind === 'none' ? [Sparkles, 'Enhancing needs a script source', 'Set Up'] : state.kind === 'incomplete' ? [KeyRound, `${state.provider.manifest.name} needs its key`, 'Add Key']
    : drafting ? [Sparkles, `${state.provider.manifest.name} writes the draft`, 'Change'] : [PenLine, 'Your words are used as written', 'Sources'];
  return <>
    <form className="av-card" onSubmit={(e) => { e.preventDefault(); if (!empty && !attachments.busy && !task.busy) void start(); }}>
      <p className="av-next">Give a photo or illustrated presenter a voice with your script or recording.</p>
      <div className="av-create" inert={task.busy}>
        <div className="av-editor">
          <div className="av-modes" role="group" aria-label="Narration source">
            <button type="button" aria-pressed={!audio} disabled={task.busy} onClick={()=>setAudio(false)}>Script</button>
            <button type="button" aria-pressed={audio} disabled={task.busy||attachments.attached} onClick={()=>setAudio(true)}>Audio</button>
          </div>
          {audio && narration.body}
      <label className="av-label" htmlFor={id}>{audio?'Optional caption text':drafting ? 'Describe the video' : 'Write what to say'}</label>
      <textarea id={id} rows={1} maxLength={20_000} value={audio?captions:text} onChange={e=>patch(audio?{captions:e.target.value}:{text:e.target.value})} placeholder={audio?'Write the words in your recording for captions.':drafting ? 'e.g., A short and friendly welcome for new people, with one clear next step...' : 'e.g., Welcome to our new team! A blank line starts the next scene of your video...'}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      <div hidden={audio}>{attachments.picker}</div>
      <div className="av-selection">
        <AvatarTiles onMedia={()=>{setAudio(false);attachments.choose();}} chosen={avatar} onOpen={setOpen} onRemove={() => setPicked(null)} />
        <button type="button" className="av-choice" disabled={task.busy} onClick={()=>setOpen('new')}>Add a portrait</button>
        {!audio && <button type="button" disabled={task.busy} className="av-choice" onClick={()=>chooseVoice(true)}>
          Voice · {voice?.name??'Pick a voice'} <ChevronDown size={14}/></button>}
        {illustrated && face?.manifest.location === 'browser' && <label>Voice animation <select className="input" aria-label="Voice animation" value={animation} disabled={task.busy}
          onChange={e=>movement(e.target.value as typeof animation)}>
          <option value="off">Off</option><option value="gentle">Gentle</option><option value="lively">Lively</option>
        </select></label>}
      </div>
      {picked && avatars && !avatar && <Notice tone="warn">Your presenter is missing or needs permission. Choose another presenter or <a href="#/avatars">review permission</a>.</Notice>}
      <Movement illustrated={!!illustrated} mouth={animation !== 'off'} directions={directions} disabled={task.busy}
        prompt={motion.draft.prompt} onChange={prompt => motion.patch({ prompt })} />
      {!audio && <label className="av-switch"><input type="checkbox" role="switch" checked={write} disabled={attachments.attached || !writer} aria-describedby={`${id}-info`} onChange={(e) => setWrite(e.target.checked)} />Enhance prompt</label>}
        </div>
        <Starters chosen={illustrated??avatar?.id} locked={task.busy} choose={setPicked} more={()=>setOpen('pick')}/>
      </div>
      <p className="av-next">{needsSetup ? 'You can open a draft now. Finish animation setup before generating in Studio.'
        : 'Review your editable scenes in Studio, then generate and export your video.'}</p>
      <div className="av-bar"><div className="av-options" inert={task.busy}>
        <Pick label={`Video shape: ${shape.name}`} className="av-choice" width={128} place="above" trigger={<Trigger icon={<shape.icon size={18} aria-hidden="true" />} />}>{(close) => SHAPES.map(({ value, name, icon: Icon }) => <Row key={value} icon={<Icon size={16} aria-hidden="true" />} title={name} on={value === aspect} onClick={() => { patch({aspect:value}); close(); }} />)}</Pick>
        {face?.talkingPhoto && face.manifest.location !== 'browser' && <Pick label={`Animation resolution: ${settings.resolution}`} className="av-choice av-res" width={128} place="above" trigger={<Trigger text={settings.resolution} />}>{(close) => RESOLUTIONS.map((r) => <Row key={r} title={r} on={r === settings.resolution} disabled={!face.talkingPhoto?.resolutions.includes(r)} onClick={() => { app.updateSettings({ resolution: r }); close(); }} />)}</Pick>}
        {!audio && <Pick label="Kind of shot: fast" className="av-choice av-fast" width={272} place="above" trigger={<Trigger icon={<Zap size={16} aria-hidden="true" />} text="Fast" />}>{(close) => <>
          <Row icon={<Zap size={16} aria-hidden="true" />} title="Fast" text="Prepare an editable scene in Studio" on onClick={close} /><Row icon={<Gem size={16} aria-hidden="true" />} title="Motion shot" text={avatar ? 'Animate a portrait with a paid fal account' : 'Choose a portrait first · paid fal account'} onClick={() => { close(); if (avatar) setShot(true); else setOpen('pick'); }} /></>}</Pick>}
        {!audio && <Pick label={`Length: ${drafting && seconds ? inWords(seconds) : 'auto'}`} className="av-choice av-long" width={242} place="over" look="av-length" trigger={<Trigger icon={<Hourglass size={16} aria-hidden="true" />} text={drafting && seconds ? inWords(seconds) : 'Auto'} />}>{() => <Length value={drafting ? seconds : 0} locked={!drafting} onChange={setSeconds} />}</Pick>}
      </div>
      <div className="av-send">
        {task.busy ? <div className="av-info"><span role="status">{progressText(task.progress, drafting ? 'Writing your scenes...' : 'Opening the studio...')}</span><button type="button" onClick={task.cancel}>Cancel</button></div>
          : audio ? <div className="av-info">One recording · One scene</div> : <div className="av-info"><InfoIcon size={16} aria-hidden="true" /><span id={`${id}-info`}>{info}</span><a href="#/settings?stage=script">{action}</a></div>}
        <span data-tip={empty ? audio?'Choose and confirm a recording first':'Add some words or a file first' : undefined}><button type="submit" className="av-go" disabled={empty || attachments.busy || task.busy}><b>{drafting?'Write scenes':audio||needsSetup?'Open in Studio':'Generate'}</b><ArrowUp size={16} aria-hidden="true" /></button></span></div></div>
    </form>
    {choosing && <VoiceDialog open value={voice} onClose={()=>chooseVoice(false)} onPick={v=>{selectSpeaker(v);chooseVoice(false);}}/>}
    {shot&&<MotionShot key={`${avatar?.photoAssetId}-${avatar?.consent.attestedAt}`} avatar={avatar} aspect={aspect} script={text} voice={voice} close={()=>setShot(false)}/>}
    <AvatarWindows avatars={avatars} chosen={avatar} open={open} onOpen={setOpen} onPick={setPicked} />
    <p className="av-help"><span>Need pictures or clips?</span><a href="#/creative">Go to Creative Studio</a></p>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {task.warning && <Notice tone="warn">{task.warning}</Notice>}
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
