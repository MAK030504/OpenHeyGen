import { useT } from '../../shell/language.ts';
import type { Aspect, VoiceChoice } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Notice } from '@openheygen/ui-theme';
import { ArrowUp, AudioLines, ChevronDown, FileText, Paperclip, Plus, Settings2, SwatchBook, TextAlignStart, UserRound, WandSparkles } from 'lucide-react';
import { useRef } from 'react';
import { useApp, useAssetUrl, useCollection, useProjects } from '../../services.tsx';
import { useFrame } from '../../shell/frame.ts';
import { handBrief } from '../agent/brief.ts';
import { openWithFiles, useAttachments } from '../common/attachments.tsx';
import { parseScript } from '../common/script-text.ts';
import { useVoices, voiceChoice } from '../common/sources.tsx';
import { ASPECTS } from '../common/ui.tsx';
import { useTabDraft } from '../common/tab-draft.ts';
import { useTask } from '../common/use-task.ts';
import { templates } from '../templates-data.ts';
import { Pick, Row } from './pick.tsx';

const emptyComposer = { text:'', aspect:'16:9' as Aspect, avatarId:'', kitId:'' };
const emptyChoices={mode:'' as 'script'|'agent'|'',voiceId:'',providerId:'',name:'',later:false};
const STARTERS = [{ label: 'Course Lesson', template: 'short-lesson' }, { label: 'Product Tour', template: 'product-tour' }];
/** A script goes in, a project comes out. Everything chosen here can be changed in the studio. */
export function Composer({ initialMode = 'script' }: { initialMode?: 'script' | 'agent' }) {
  const t = useT();
  const app = useApp(); const { store } = app; const { openImport } = useFrame(); const task = useTask();
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? []; const kits = useCollection('brandKits') ?? []; const projects = useProjects();
  const {draft, patch, clear} = useTabDraft('workspace-video', emptyComposer, d=>['16:9','9:16','1:1'].includes(d.aspect) && d.text.length <= 20000);
  const { text, aspect } = draft;
  const setText = (value:string|((s:string)=>string)) => patch({text:typeof value==='function'?value(text):value}); const field = useRef<HTMLTextAreaElement>(null); const brandButton=useRef<HTMLButtonElement>(null);
  const {draft:choices,patch:choose,clear:clearChoices}=useTabDraft('workspace-choices',emptyChoices,d=>['','script','agent'].includes(d.mode));
  const mode=choices.mode||initialMode;
  const setMode=(mode:'script'|'agent')=>choose({mode}); const setAspect = (aspect:Aspect)=>patch({aspect});
  const setVoiceOverride=(v:VoiceChoice|null)=>choose({voiceId:v?.voiceId??'',providerId:v?.providerId??'',name:v?.name??'',later:!v});
  const avatar=draft.avatarId ? avatars.find(a=>a.id===draft.avatarId) : avatars[0];
  const kit=kits.find(k=>k.id===draft.kitId);
  const source = app.bound('voice')?.adapter.manifest.id;
  // The voice used last, as long as it still comes from the chosen source.
  const last = [...projects ?? []].sort((a, b) => b.updatedAt - a.updatedAt).flatMap((p) => p.scenes.map((s) => s.voice)).find((v) => v && v.providerId === source) ?? null;
  const voice=choices.later ? null : choices.voiceId && choices.providerId===source
    ? {voiceId:choices.voiceId,providerId:choices.providerId,name:choices.name,speed:1,volume:1}
    : avatar?.voice?.providerId===source ? avatar?.voice??last : last;
  const agent=mode==='agent';
  // Files supplied on their own open directly as editable scenes. A typed brief
  // or an explicit Agent choice keeps those files with the planner instead.
  const attachments=useAttachments(task.busy,()=>{
    if (!choices.mode && !text.trim()) setMode('script');
  },agent?'Documents join your brief. Pictures stay in the browser.':'Script mode uses your words first, then document text.');
  const face = useAssetUrl(avatar?.photoAssetId); const empty = !text.trim() && !attachments.attached;
  const send = () => agent ? handBrief({ text: text.trim(), files:attachments.files, aspect, avatarId: avatar?.id ?? null, voice, brandKitId: kit?.id ?? null }) : void task.run(({ signal }) => openWithFiles(store, { aspect, scripts: parseScript(text), avatarId: avatar?.id ?? null, voice, brandKitId: kit?.id ?? null }, attachments.files, signal).then(()=>{clear();clearChoices();}));
  const add = (script: string) => { setMode('script'); setText((t) => (t.trim() ? `${t.trim()}\n\n${script}` : script)); };
  return <>
    <form className="hm-box" onSubmit={(e) => { e.preventDefault(); if (!empty && !attachments.busy) send(); }}>
      <div className="hm-chips">
        <Pick label={`${t('Avatar')}: ${avatar?.name ?? t('none')}`} className="hm-chip" trigger={<><i className="hm-round">{face ? <img src={face} alt="" /> : <UserRound size={18} aria-hidden="true" />}</i><Words title={avatar?.name ?? t('No avatar')} text={t('Avatar')} /></>}>{(close) => <>
          <Row title={t('No avatar')} on={!avatar} onClick={() => { patch({avatarId:'none'}); close(); }} />
          {avatars.map((a) => <Row key={a.id} title={a.name} on={a.id === avatar?.id} onClick={() => { patch({avatarId:a.id}); choose({voiceId:'',providerId:'',name:'',later:false}); close(); }} />)}<a className="hm-row" href="#/avatars?new=1">{t('Add a portrait')}</a></>}</Pick>
        <Pick label={`${t('Voice')}: ${voice?.name ?? t('none')}`} className="hm-chip" trigger={<><i className="hm-round hm-tint"><AudioLines size={18} aria-hidden="true" /></i><Words title={voice?.name ?? t('Choose later')} text={t('Voice')} /></>}>{(close) => <VoiceRows value={voice} onPick={(v) => { setVoiceOverride(v); close(); }} />}</Pick>
        <Pick opener={brandButton} label={`${t('Brand system')}: ${kit?.name ?? t('none')}`} className="hm-chip" trigger={<><i>{kit ? <span className="hm-swatch">{kit.colors.slice(0, 3).map((c, i) => <span key={i} style={{ background: c }} />)}</span> : <SwatchBook size={18} aria-hidden="true" />}</i><Words title={kit?.name ?? t('None')} text={t('Brand System')} /></>}>{(close) => <>
          <Row title={t('None')} on={!kit} onClick={() => { patch({kitId:''}); close(); }} />
          {kits.map((k) => <Row key={k.id} title={k.name} on={k.id === kit?.id} onClick={() => { patch({kitId:k.id}); close(); }} />)}<a className="hm-row" href="#/brand">{t('Open brand systems')}</a></>}</Pick>
      </div>
      <textarea ref={field} aria-label={t(agent ? 'Describe the video' : 'Your script')} maxLength={20_000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t(agent ? 'Who the video is for, what it should cover, and the tone' : 'Type or paste your script. A blank line starts a new scene.')}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      {attachments.picker}
      <div className="hm-tools">
        <Pick label={t('Add')} className="icon-btn hm-add" trigger={<Plus size={20} aria-hidden="true" />}>{(close) => <>
          <Row icon={<SwatchBook size={17} aria-hidden="true" />} title={t('Brand system')} onClick={()=>{close();brandButton.current?.click();}}/>
          <Row icon={<FileText size={17} aria-hidden="true" />} title={t('Import a script')} onClick={() => { close(); openImport(); }} /><Row icon={<Paperclip size={17} aria-hidden="true" />} title={t('Pictures and documents')} disabled={attachments.busy} onClick={() => { close(); attachments.choose(); }} /></>}</Pick>
        <Pick label={`${t('Video shape')}: ${t(ASPECTS.find((a) => a.value === aspect)!.name)}`} className="icon-btn" width={210} trigger={<Settings2 size={18} aria-hidden="true" />}>{(close) => ASPECTS.map(({ value, name, icon: Icon }) => <Row key={value} icon={<Icon size={17} aria-hidden="true" />} title={`${t(name)} ${value}`} on={value === aspect} tick onClick={() => { setAspect(value); close(); }} />)}</Pick>
        <Pick label={`${t('Mode')}: ${t(agent ? 'agent' : 'script')}`} className="hm-mode" trigger={<><TextAlignStart size={16} aria-hidden="true" />{t(agent ? 'Agent' : 'Script')}<ChevronDown size={14} aria-hidden="true" /></>}>{(close) => <>
          <Row icon={<TextAlignStart size={17} aria-hidden="true" />} title={t('Script')} text={t('Spoken word for word')} on={!agent} onClick={() => { setMode('script'); close(); }} /><Row icon={<WandSparkles size={17} aria-hidden="true" />} title={t('Agent')} text={t('Plans the scenes for you to change')} on={agent} onClick={() => { setMode('agent'); close(); }} /></>}</Pick>
        <span onClick={empty ? () => field.current?.focus() : undefined}><button type="submit" className="icon-btn hm-send" aria-label={t(agent ? 'Send to the agent' : 'Start video')} title={t(agent ? 'Send to the agent' : 'Start video')} disabled={empty || attachments.busy}><ArrowUp size={18} aria-hidden="true" /></button></span>
      </div>
    </form>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <ul className="hm-pills">
      {STARTERS.map(({ label, template }) => { const found = templates.find((t) => t.id === template); return found ? <li key={label}><button type="button" onClick={() => add(found.scenes.map((s) => s.script).join('\n\n'))}>{t(label)}</button></li> : null; })}
      <li><a href="#/brand">{t('Use Brand System')}</a></li><li><button type="button" aria-haspopup="dialog" onClick={openImport}>{t('Import script')}</button></li><li><a href="#/translate">{t('Make a translation')}</a></li></ul>
  </>;
}
function Words({ title, text }: { title: string; text: string }) { return <span><b>{title}</b><small>{text}</small></span>; }
/** Asks the chosen source for its voices only once the list is opened. */
function VoiceRows({ value, onPick }: { value: VoiceChoice | null; onPick: (v: VoiceChoice | null) => void }) {
  const t = useT();
  const { source, voices, loading, error } = useVoices(); const id = source?.adapter.manifest.id;
  return <><Row title={t('Choose later')} on={!value} onClick={() => onPick(null)} />
    {loading ? <p role="status">{t('Getting the voice list')}</p> : error ? <p role="alert">{error}</p> : voices && !voices.length ? <p>{t('This source has no voices.')}</p> : null}
    {id ? voices?.map((v) => <Row key={v.id} title={v.name} text={v.language} on={v.id === value?.voiceId && id === value.providerId} onClick={() => onPick(voiceChoice(id, v))} />) : null}
    <a className="hm-row" href={id ? '#/voices' : '#/settings?stage=voice'}>{t(id ? 'Listen to voices' : 'Set up a voice source')}</a></>;
}
