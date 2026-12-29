import type { Avatar, AvatarLayout, Scene } from '@openheygen/contracts';
import { hasConsent, usesMotion } from '@openheygen/studio-core';
import { Button, Notice, Slider, Tabs } from '@openheygen/ui-theme';
import { ChevronDown, ChevronRight, CircleArrowUp, CirclePause, Play, Settings2, UserRound, Wand } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTeam } from '../../pages/team/client.ts';
import { brandRule, presenterAllowed } from '../../pages/brand/policy.ts';
import { illustration } from '../../pages/avatars/illustration.ts';
import { EditAppearance } from '../../pages/avatars/edit-appearance.tsx';
import { ChooseAvatar } from '../../pages/batch/choose.tsx';
import { cleanPicture, PICTURE_TYPES } from '../../pages/common/photo.ts';
import { SearchBox } from '../../pages/common/ui.tsx';
import { useApp, useAssetUrl } from '../../services.tsx';
import { RecordingPill } from '../audio.tsx';
import { ColorField, Dial, FileButton, Fold, percent } from '../controls.tsx';
import { useEditor, usePanelHead, usePlayer } from '../context.tsx';
import { LAYOUTS } from '../toolbar.tsx';
import { VoicePicker, VoiceSample, VoiceSliders } from '../voice.tsx';

function Face({ avatar, chosen, onPick }: { avatar: Avatar; chosen: boolean; onPick: (id: string) => void }) {
  const url = useAssetUrl(avatar.photoAssetId); const blocked = !hasConsent(avatar);
  return <button type="button" className="ed-avatar" aria-pressed={chosen} disabled={blocked} title={blocked ? `Confirm you may use this photo of ${avatar.name} in Avatars first` : avatar.name} onClick={() => onPick(avatar.id)}>{url ? <img src={url} alt="" /> : <UserRound size={20} />}<span>{avatar.name}</span></button>;
}
type Shelf = 'ready' | 'blocked';
function AvatarList() {
  const { state, scene, avatars:allAvatars, project, openTool } = useEditor();
  const rule = brandRule(useTeam(),project.id);
  const avatars = allAvatars.filter(a=>presenterAllowed(a.id,rule)); const [query, setQuery] = useState(''); const [shelf, setShelf] = useState<Shelf>('ready');
  const blocked = avatars.filter((a) => !hasConsent(a)); const tab = blocked.length ? shelf : 'ready'; const q = query.trim().toLowerCase();
  const shown = (tab === 'blocked' ? blocked : avatars.filter(hasConsent)).filter((a) => a.name.toLowerCase().includes(q));
  const [browse, setBrowse] = useState(false);
  const library = rule.presenters ? <p className="small muted">Only approved presenters appear here.</p> : <><Button onClick={() => setBrowse(true)}>Browse public avatars</Button>
    {browse && <ChooseAvatar open avatars={avatars.filter(hasConsent)} used={[]} initialPublic
      onClose={() => setBrowse(false)} onPick={avatarId => {
        const voice = avatars.find(a => a.id === avatarId)?.voice;
        state.updateScene(scene.id, { avatarId, ...(voice ? { voice } : {}) });
        setBrowse(false); openTool('avatar');
      }} />}</>;
  if (rule.presenters && !avatars.length) return <p role="status">No team-approved presenters are available here. Ask your administrator to approve one in Brand Systems.</p>;
  if (!avatars.length) return <><p className="small muted">You have no avatars yet. An avatar is a photo of someone who agreed to be animated.</p>{library}<a className="btn btn-block btn-primary" href="#/avatars?new=1">Add an avatar</a></>;
  return <>
    {blocked.length ? <Tabs value={tab} onChange={setShelf} options={[{ value: 'ready', label: 'Ready to use' }, { value: 'blocked', label: 'Need permission' }]} /> : null}
    {library}
    <SearchBox label="Search avatars" value={query} onChange={setQuery} />
    {tab === 'blocked' ? <p className="small muted">Confirm that you may use these photos before you animate them. <a href="#/avatars">Go to avatars</a></p> : null}
    {shown.length ? <div className="ed-grid2">{shown.map((a) => <Face key={a.id} avatar={a} chosen={a.id === scene.avatarId} onPick={(avatarId) => { state.updateScene(scene.id, { avatarId, ...(a.voice ? { voice:a.voice } : {}) }); openTool('avatar'); }} />)}</div>
      : <p className="small muted">{q ? 'No avatars match. Try another name.' : 'No avatar is ready yet. Confirm that you may use a photo first.'}</p>}
    {!rule.presenters && <a className="btn btn-block" href="#/avatars?new=1">Add an avatar</a>}
  </>;
}

export default function AvatarPanel() {
  const { scene, sceneIndex, avatars, page } = useEditor(); const avatar = avatars.find((a) => a.id === scene.avatarId); const listing = page === 'replace';
  useEffect(() => {
    if (page === 'background') document.getElementById('ed-background')?.scrollIntoView({ block: 'start' });
  }, [page]);
  usePanelHead(listing ? 'Change Avatar' : 'Avatar & Voice', listing ? undefined : `(Scene ${sceneIndex + 1})`);
  return listing ? <AvatarList /> : <Presenter avatar={avatar} />;
}

/** Head and shoulders for the background tiles. */
const Bust = () => <svg viewBox="0 0 54 54" aria-hidden="true"><path d="M27 11c6 0 9.5 4 9.5 10.5 0 5-1.5 9-4 11.5v4c0 2 16 4.5 17 17H4.5c1-12.5 17-15 17-17v-4c-2.5-2.5-4-6.5-4-11.5C17.5 15 21 11 27 11Z" fill="currentColor" /></svg>;
type Drawer = 'motion' | 'picture' | 'colour' | 'voice' | null;
/** Half the short side of a full HD frame, so that the rounding can be told in pixels. */
const ROUND = 540;

function Presenter({ avatar }: { avatar: Avatar | undefined }) {
  const { store } = useApp(); const { state, scene, project, face, player, voiceFor, openTool } = useEditor(); const { voice, layout, background: bg } = scene;
  const rule = brandRule(useTeam(),project.id);
  const allowed = !scene.avatarId || presenterAllowed(scene.avatarId,rule);
  const [editing, edit] = useState(false);
  const photo = useAssetUrl(avatar?.photoAssetId); const [open, setOpen] = useState<Drawer>(null); const playing = usePlayer(player, (s) => s.playing || s.loading);
  const set = (patch: Partial<Scene>, key?: string) => state.updateScene(scene.id, patch, key ? { key: `${key}:${scene.id}` } : {});
  const setAll = (patch: Partial<Scene>) => state.update((p) => ({ ...p, scenes: p.scenes.map((s) => patch.voice && s.audioAssetId ? s : { ...s, ...patch }) }));
  const setLayout = (patch: Partial<AvatarLayout>, key?: string) => set({ layout: { ...layout, ...patch } }, key);
  const many = project.scenes.length > 1; const manifest = face?.adapter.manifest; const toggle = (d: Drawer) => setOpen(open === d ? null : d); const sample = voice && voiceFor(scene)?.adapter.voice;
  const position = (label: string, axis: 'x' | 'y') => <Slider label={label} min={0} max={1} step={0.01} value={layout[axis]} format={percent} onChange={(v) => setLayout({ [axis]: v }, `layout-${axis}`)} />;
  return <>
    <Part title="Avatar"><button type="button" className="ed-chosen" onClick={() => openTool('avatar', 'replace')}><i>{photo ? <img src={photo} alt="" /> : <UserRound size={20} />}</i><span><b>{avatar?.name ?? 'No avatar yet'}</b>{avatar ? 'Change avatar' : 'Pick a presenter'}</span><ChevronRight size={16} aria-hidden="true" /></button></Part>

    {!allowed && <Notice tone="warn">Choose an approved presenter before rendering or sharing this scene.</Notice>}
    {!rule.presenters && avatar && hasConsent(avatar) && <Button onClick={() => edit(true)}>Edit appearance</Button>}
    {!rule.presenters && avatar && editing && <EditAppearance key={avatar.id} avatar={avatar} close={() => edit(false)} onSaved={a => set({ avatarId: a.id })} />}
    <Part title="Voice">
      {scene.audioAssetId ? <><RecordingPill scene={scene} /><p className="small muted">This scene uses a recording. Remove it to use a generated voice.</p></> : <>
        <div className="ed-voicecard">{sample ? <VoiceSample scene={scene} voice={voice} source={voiceFor(scene)} className="ed-hear" /> : <i className="ed-hear"><Play size={16} aria-hidden="true" /></i>}
          <button type="button" aria-expanded={open === 'voice'} title={voice ? 'Change voice' : undefined} onClick={() => toggle('voice')}>{voice ? voice.name : 'Choose a voice'}</button></div>
        {open === 'voice' ? <VoicePicker value={voice} onPick={(v) => { set({ voice: v }); setOpen(null); }} /> : null}</>}
    </Part>

    {voice && !scene.audioAssetId && <Part title="Voice settings">
      <div className="ed-voice-controls"><VoiceSliders scene={scene} voice={voice} /></div>
    </Part>}
    {avatar && hasConsent(avatar) && illustration(avatar) &&
      <Part title="Voice animation">
        <select className="input" aria-label="Voice animation" value={layout.speechMotion ?? 'off'}
          onChange={e => setLayout({ speechMotion: e.target.value === 'off' ? undefined : e.target.value as AvatarLayout['speechMotion'] })}>
          <option value="off">Off</option><option value="gentle">Gentle</option><option value="lively">Lively</option>
        </select>
        <p className="small muted">{manifest?.location === 'browser' ? 'Generate the scene to animate the illustrated mouth and eyes from the narration. Preview and export run here.' : 'Choose Still photo in Motion Engine to use voice animation locally. Generated face videos take priority.'}</p>
      </Part>}

    <Part title="Motion Engine">
      <div className="ed-engine"><a href="#/settings?stage=talking-photo" title="Change the animation source"><i aria-hidden="true">{(manifest?.name ?? '?').slice(0, 1)}</i><span>{manifest?.name ?? 'Choose a source'}</span><ChevronDown size={16} aria-hidden="true" /></a>
        <button type="button" aria-label="Movement settings" title="Movement settings" aria-expanded={open === 'motion'} onClick={() => toggle('motion')}><Settings2 size={18} style={{ scale: '-1 1' }} /></button></div>
      {open === 'motion' ? <div className="ed-drawer">{manifest ? <p className="small muted">{manifest.tagline}</p> : <Notice tone="hint">No AI source is set up to animate the photo.</Notice>}
        {face && !usesMotion(face) ? <p className="small muted">{manifest?.location === 'browser' ? 'Movement directions need a source that animates the photo.' : 'This source decides the movement by itself, so there is nothing to describe here.'}</p>
          : <label className="field"><span>Movement</span><textarea className="input" data-doc maxLength={500} placeholder="For example: calm, small nods, friendly smile" value={scene.motionPrompt} onChange={(e) => set({ motionPrompt: e.target.value }, 'motion')} /><span className="small muted">Optional. Changing it means this scene must be generated again.</span></label>}</div> : null}
    </Part>

    <Part title="Avatar Background" id="ed-background">
      <div className="ed-backs"><button type="button" className="own" aria-expanded={open === 'picture'} aria-pressed={bg.kind === 'image'} onClick={() => toggle('picture')}><i><Wand size={16} aria-hidden="true" /></i>Customize</button>
        <button type="button" onClick={() => {state.select(scene.id);openTool('ai','remove')}}><i><Bust /></i>Remove</button>
        <button type="button" className="colour" aria-expanded={open === 'colour'} aria-pressed={bg.kind === 'color'} onClick={() => toggle('colour')}><i><Bust /></i>Color</button></div>
      {open === 'colour' ? <div className="ed-drawer"><ColorField label="Color" value={bg.kind === 'color' ? bg.color : ''} onChange={(color) => set({ background: { kind: 'color', color } }, 'background')} /></div> : null}
      {open === 'picture' ? <div className="ed-drawer"><FileButton accept={PICTURE_TYPES.join(',')} onFiles={async ([file]) => { const asset = await store.addAsset({ kind: 'image', name: file!.name, blob: await cleanPicture(file!) }); state.updateScene(scene.id, { background: { kind: 'image', assetId: asset.id } }); }}>{bg.kind === 'image' ? 'Replace the picture' : 'Use a picture'}</FileButton>
        <p className="small muted">The background shows around the avatar, so make the avatar smaller or use a circle to see it.</p></div> : null}
    </Part>

    <Part title="Layout"><div className="ed-pair" role="group" aria-label="Layout">{(['full', 'circle'] as const).map((mode) => <button key={mode} type="button" aria-pressed={layout.mode === mode} onClick={() => setLayout({ mode, ...LAYOUTS[mode].start })}>{LAYOUTS[mode].name}</button>)}</div></Part>
    <hr className="ed-hr" />
    <Dial label="Radius" unit="px" max={ROUND} value={(layout.mode === 'circle' ? 1 : layout.radius) * ROUND} onChange={(v) => setLayout({ ...(layout.mode === 'circle' ? { mode: 'full' as const } : {}), radius: v / ROUND }, 'radius')} />
    <Dial label="Zoom" unit="%" min={20} from={100} max={250} value={layout.scale * 100} onChange={(v) => setLayout({ scale: v / 100 }, 'scale')} />
    <div className="ed-foldouts">
      {many ? <Fold title="Use in All Scenes">{allowed && scene.avatarId ? <Button block onClick={() => setAll({ avatarId: scene.avatarId })}>This avatar</Button> : null}{voice && !scene.audioAssetId ? <><Button block onClick={() => setAll({ voice })}>This voice</Button>
        {project.scenes.some((s) => s.audioAssetId) ? <p className="small muted">Scenes with a recording keep their own voice.</p> : null}</> : null}
        <Button block onClick={() => setAll({ layout })}>This layout</Button><Button block onClick={() => setAll({ background: bg })}>This background</Button></Fold> : null}
      <Fold title="Position"><label className="ed-switch"><span>Close-up of the face</span><input type="checkbox" role="switch" checked={layout.mode === 'closeup'} onChange={(e) => { const mode = e.target.checked ? 'closeup' : 'full'; setLayout({ mode, ...LAYOUTS[mode].start }); }} /></label>{position('Left to right', 'x')}{position('Top to bottom', 'y')}</Fold></div>
    <div className="ed-free"><button type="button" onClick={() => player.toggle()}>{playing ? <CirclePause size={16} aria-hidden="true" /> : <CircleArrowUp size={16} aria-hidden="true" />}{playing ? 'Stop Preview' : 'Free Preview'}</button></div>
  </>;
}
const Part = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => <section id={id} className="ed-part" aria-label={title}><h3>{title}</h3>{children}</section>;
