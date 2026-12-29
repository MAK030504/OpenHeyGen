/** The left card: one block per scene, and a button for the next one. */
import type { Scene } from '@openheygen/contracts';
import { createScene, isSilentScene, sceneDuration } from '@openheygen/studio-core';
import { ArrowDown, ArrowUp, ChevronRight, Copy, Mic, PencilLine, Plus, RectangleHorizontal, Sparkles, SlidersHorizontal, Trash2, TriangleAlert, Upload, UserRound } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject, type TextareaHTMLAttributes } from 'react';
import { useApp, useAssetUrl } from '../services.tsx';
import { CloudFull } from '../shell/icons.tsx';
import { RecordingPill, useSceneAudio } from './audio.tsx';
import { PROBLEM_LABEL, useEditor } from './context.tsx';
import { MenuItem, Popover } from './menu.tsx';
import { NotesButton } from './notes.tsx';
import { addSceneAfter } from './strip.tsx';
import { TimedScript, useTimedWords } from './timing.tsx';
import { VoicePill, VoiceSettingsButton } from './voice.tsx';
import { insertPause } from './words.ts';

/** Grows with its text. field-sizing does this in CSS, but not in every browser yet. */
function GrowingText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const grow = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
    grow(); let width = el.clientWidth;
    const watch = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; grow(); } }); watch.observe(el);
    // Another font can change how many lines there are.
    let live = true; void document.fonts?.ready.then(() => { if (live) grow(); });
    return () => { live = false; watch.disconnect(); };
  }, [props.value]);
  return <textarea ref={ref} rows={1} data-doc {...props} />;
}

/** Where the cursor last was in each script, for the pause button above them. */
type Cursors = RefObject<Map<string, number>>;
const scriptId = (sceneId: string) => `ed-script-${sceneId}`;
type PlaceCursor = (sceneId: string, at: number) => void;
/** A scene that is deleted takes the focus with it, so the scene that is selected next gets it. */
const toOptions = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('.ed-scene.on .ed-more')?.focus());

export function ScriptPanel() {
  const { state, project, scene } = useEditor(); const { toast } = useApp(); const cursors: Cursors = useRef(new Map()); const audio = useSceneAudio(scene);
  const [caret, setCaret] = useState<{ sceneId: string; at: number } | null>(null);
  const putCursor: PlaceCursor = (sceneId, at) => setCaret({ sceneId, at });
  // The text field may have just mounted or changed value. Restore the caret
  // in this commit so a later frame cannot overwrite a new user selection.
  useLayoutEffect(() => {
    if (!caret) return;
    const field = document.getElementById(scriptId(caret.sceneId));
    if (!(field instanceof HTMLTextAreaElement)) return;
    field.focus();
    field.setSelectionRange(caret.at, caret.at);
  }, [caret]);
  const mute = scene.audioAssetId ? 'Pauses are for generated voices. This scene uses a recording.' : scene.script.trim() ? null : 'Write a script first, then add pauses to it.';
  const pause = () => {
    const next = insertPause(scene.script, cursors.current.get(scene.id) ?? scene.script.length);
    if (next.script === scene.script) toast('There is already a pause here. Put the cursor after another word.'); else state.updateScene(scene.id, { script: next.script }, { caret:next.cursor });
    state.select(scene.id); cursors.current.set(scene.id, next.cursor); putCursor(scene.id, next.cursor);
  };
  return <section className="ed-script" aria-label="Script">
    <div className="ed-script-head"><h2>Script</h2>
      <button type="button" className="ed-mini" aria-label="Add a pause" aria-disabled={mute !== null} title={mute ?? 'Puts "…" after the word at the cursor. Most voices pause there. How long depends on the voice.'} onClick={() => (mute ? toast(mute) : pause())}><RectangleHorizontal size={16} /></button><i aria-hidden="true" /><NotesButton /></div>
    <ol>{project.scenes.map((s, i) => <SceneBlock key={s.id} scene={s} index={i} cursors={cursors} putCursor={putCursor} />)}</ol>
    <div className="ed-script-foot"><button type="button" className="ed-addscene" onClick={() => { addSceneAfter(state, project.scenes.at(-1)!.id); putCursor(state.getSnapshot().sceneId, 0); }}><Plus size={20} strokeWidth={1.8} aria-hidden="true" />Add scene</button>
      <button type="button" className="ed-mic" aria-label="Record narration" title="Record narration for the selected scene" onClick={audio.record}><Mic size={22} strokeWidth={1.7} /></button></div>
    {audio.dialogs}
  </section>;
}

function SceneBlock({ scene, index, cursors, putCursor }: { scene: Scene; index: number; cursors: Cursors; putCursor: PlaceCursor }) {
  const { state, snap, scene: current, element, project, live, avatars, openTool, problems, fix } = useEditor();
  const avatar = avatars.find((a) => a.id === scene.avatarId); const photo = useAssetUrl(avatar?.photoAssetId); const n = index + 1;
  const row = useRef<HTMLLIElement>(null); const here = current.id === scene.id;
  // Choosing a scene in the strip or while playing brings its words into view.
  useEffect(() => { if (here) row.current?.scrollIntoView({ block: 'nearest' }); }, [here]);
  const audio = useSceneAudio(scene); const words = useTimedWords(live.scenes[index] ?? scene);
  const select = () => { if (current.id !== scene.id) state.select(scene.id); };
  const issues = (problems.get(scene.id) ?? []).filter((p) => p.code !== 'no-script');
  const timed = current.id === scene.id && element && words.length ? element : null; const label = `Script for scene ${n}`; const empty = !scene.script && !scene.audioAssetId;
  const edit = (at: number) => { state.select(scene.id); cursors.current.set(scene.id, at); putCursor(scene.id, at); };
  const withoutVoice = () => {
    const length = sceneDuration(live.scenes[index] ?? scene);
    state.updateScene(scene.id, { voice: null, audioAssetId: null, take: null, silentDurationSec: Math.max(.1, Math.min(3600, length)) });
  };
  const warnings = issues.map((p) => <button key={p.code} type="button" className="ed-issue" title={p.message} onClick={() => fix(p, scene.id)}><TriangleAlert size={12} />{PROBLEM_LABEL[p.code]}. <u>Fix</u></button>);
  return <li ref={row} className={`ed-scene ${here ? 'on' : ''}`} aria-label={`Scene ${n}`} onPointerDown={select} onFocus={select}>
    <div className="ed-who">
      <button type="button" className="ed-face" aria-label={avatar ? `Avatar of scene ${n}: ${avatar.name}. Change it` : `Pick a presenter for scene ${n}`} title={avatar ? avatar.name : 'Pick a presenter'} onClick={() => { state.select(scene.id); openTool('avatar', avatar ? null : 'replace'); }}><i>{photo ? <img src={photo} alt="" /> : <UserRound size={12} />}</i></button>
      <Popover menu label={`Scene ${n} options`} className="ed-more" width={210} trigger={<ChevronRight size={15} />}>{(close) => { const then = (job: () => void) => () => { close(); job(); }; return <>
        <MenuItem icon={<Upload size={15} />} onClick={then(audio.upload)}>Upload audio</MenuItem>
        <MenuItem icon={<Mic size={15} />} onClick={then(audio.record)}>Record narration</MenuItem>
        <MenuItem icon={<SlidersHorizontal size={15} />} onClick={then(() => {state.select(scene.id); openTool('ai','voice');})}>Voice controls</MenuItem>
        {!isSilentScene(scene) && <MenuItem onClick={then(withoutVoice)}>{scene.voice || scene.audioAssetId ? 'Remove narration' : 'Use without narration'}</MenuItem>}
        {scene.avatarId && <MenuItem onClick={then(() => state.updateScene(scene.id, { avatarId: null, take: null }))}>Remove presenter</MenuItem>}
        <MenuItem icon={<Plus size={15} />} onClick={then(() => addSceneAfter(state, scene.id))}>Add a scene below</MenuItem>
        <MenuItem icon={<Copy size={15} />} onClick={then(()=>state.copy(scene.id))}>Copy scene</MenuItem>
        <MenuItem icon={<Plus size={15} />} disabled={!snap.clipKind} onClick={then(()=>state.paste(scene.id))}>{snap.clipKind==='layer'?'Paste layer':'Paste scene below'}</MenuItem>
        <MenuItem icon={<Copy size={15} />} onClick={then(() => state.addScene(createScene(scene), scene.id))}>Duplicate</MenuItem>
        <MenuItem icon={<ArrowUp size={15} />} disabled={index === 0} onClick={then(() => state.moveScene(scene.id, -1))}>Move up</MenuItem>
        <MenuItem icon={<ArrowDown size={15} />} disabled={index === project.scenes.length - 1} onClick={then(() => state.moveScene(scene.id, 1))}>Move down</MenuItem>
        <MenuItem icon={<Trash2 size={15} />} danger disabled={project.scenes.length === 1} onClick={then(() => { state.removeScene(scene.id); toOptions(); })}>Delete</MenuItem>
      </>; }}</Popover>
    </div>
    <div className="ed-scene-body">
      {timed ? <TimedScript scene={scene} element={timed} words={words} label={label} onEdit={edit} />
        : <div className="ed-write"><GrowingText id={scriptId(scene.id)} className="ed-text" aria-label={label} dir="auto" placeholder={scene.audioAssetId ? 'Type what the recording says, for captions' : isSilentScene(scene) ? 'Type optional captions' : 'Type a script or upload a recording'} value={scene.script}
          onBlur={(e) => { cursors.current.set(scene.id, e.currentTarget.selectionEnd); }}
          onSelect={(e) => { cursors.current.set(scene.id, e.currentTarget.selectionEnd); }} onChange={(e) => { cursors.current.set(scene.id, e.target.selectionEnd); state.updateScene(scene.id, { script: e.target.value }, { key: `script:${scene.id}`, caret:e.target.selectionEnd }); }} /><PencilLine size={17} aria-hidden="true" /></div>}
      {empty ? null : warnings}
      {empty ? <><div className="ed-start"><button type="button" onClick={audio.upload}><CloudFull size={15} />Upload audio</button><button type="button" onClick={() => { state.select(scene.id); openTool('ai', 'script'); }}><Sparkles size={14} fill="currentColor" aria-hidden="true" />Script Writer</button></div>{warnings}</>
        : <div className="ed-scene-foot">{scene.audioAssetId ? <RecordingPill scene={scene} /> : <VoicePill scene={scene} />}<VoiceSettingsButton scene={scene} /></div>}
      {isSilentScene(scene) ? <SceneLength scene={scene} index={index} />
        : !scene.voice && !scene.audioAssetId && <button className="ed-quiet" type="button" onClick={withoutVoice}>Use without narration</button>}
    </div>
    {audio.dialogs}
  </li>;
}

function SceneLength({ scene, index }: { scene: Scene & { silentDurationSec: number }; index: number }) {
  const { state } = useEditor();
  const { toast } = useApp();
  const [draft, edit] = useState<string>();
  const save = () => {
    if (draft === undefined) return;
    const seconds = Number(draft);
    edit(undefined);
    if (!Number.isFinite(seconds) || seconds < .1 || seconds > 3600) {
      toast('Enter a scene length between 0.1 and 3,600 seconds.');
      return;
    }
    if (seconds !== scene.silentDurationSec) state.updateScene(scene.id, { silentDurationSec: seconds });
  };
  return <label className="ed-length">No narration
    <input type="number" className="input" min={.1} max={3600} step="any" aria-label={`Scene ${index + 1} length in seconds`}
      value={draft ?? Number(scene.silentDurationSec.toFixed(3))} onChange={e => edit(e.currentTarget.value)} onBlur={save}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') edit(undefined); }} />
    seconds
  </label>;
}
