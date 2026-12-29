import type { VoiceChoice } from '@openheygen/contracts';
import { Button, IconButton, Notice } from '@openheygen/ui-theme';
import { ChevronDown, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { useCapture } from '../../editor/capture.ts';
import { useApp } from '../../services.tsx';
import { inItem, useFocusBack, useKeepFocus } from '../common/focus.ts';
import { LANGUAGES } from '../common/languages.ts';
import { line } from '../common/local.ts';
import { DataNote, SetupNotice, voiceChoice } from '../common/sources.tsx';
import { useTask } from '../common/use-task.ts';
import { VoiceDialog } from '../voices/dialog.tsx';
import { PlayVoice } from '../voices/sample.tsx';
import { pronunciations, speechLocale } from './apply.ts';
import { locale, localeKey, ruleFor } from './locale.ts';
import { phonemes, spokenRule } from './pronunciation.ts';
import { shortRecording, withRecordings } from './recorded-speech.ts';
import { TERM_LIMIT, type Entry, type Term } from './terms.ts';

type Kind = 'say' | 'translate';
const examples = [...LANGUAGES,'en-US','en-GB','fr-CA','es-MX'];
interface Preview { term:Term; voice:VoiceChoice|null; choose:()=>void }
interface Props {
  term:Term;
  ref:Ref<HTMLElement>;
  onChange:(term:Term)=>Promise<boolean | undefined>;
  onDelete:()=>void;
}

export function Detail({ term, ref, onChange, onDelete }:Props) {
  const [kind, setKind] = useState<Kind>(!term.say.length && term.translate.length ? 'translate' : 'say');
  const [editing, setEditing] = useState<string | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const keep = useKeepFocus();
  const source = useApp().bound('voice')?.adapter;
  const [selected,pick] = useState<VoiceChoice|null>(null), [choosing,show] = useState(false);
  const voice = selected && selected.providerId===source?.manifest.id ? selected :
    source?.voice?.defaultVoice ? voiceChoice(source.manifest.id,source.voice.defaultVoice) : null;
  const preview:Preview = {term,voice,choose:()=>show(true)};
  const list = term[kind], one = kind === 'say' ? 'pronunciation' : 'translation';
  const paused = kind==='translate' && term.keep;
  const put = async (e:Entry) => {
    const next = editing==='new' ? [...list,e] : list.map(x=>x.id===editing ? e : x);
    if (await onChange({...term,[kind]:next})) setEditing(null);
  };
  const form = (entry?:Entry) => <EntryForm key={entry?.id ?? 'new'} kind={kind} entry={entry} list={list} preview={preview} canPlay={!!source}
    back={()=>entry ? inItem(entry.id) : add.current} onSave={put} onCancel={()=>setEditing(null)} />;
  return <section ref={ref} className="gd" aria-label={term.text}>
    <div className="gd-top"><h2>{term.text}</h2><IconButton label={'Delete '+term.text} onClick={onDelete}><Trash2 size={18}/></IconButton></div>
    {(term.keep || !!term.say.length || !!term.translate.length) && <Result term={term} provider={source?.manifest.id}/>}
    <div className="gd-tabs" role="group" aria-label="Rules of this term">
      {([['say','Pronunciations'],['translate','Translations']] as const).map(([value,label])=>
        <button key={value} type="button" aria-pressed={kind===value} onClick={()=>{setKind(value);setEditing(null);}}>{label}</button>)}
    </div>
    {kind==='translate' ? <>
      <label className="pg-check"><input type="checkbox" checked={term.keep} onChange={e=>{
        setEditing(null);
        void onChange({...term,keep:e.target.checked});
      }}/>Keep the original spelling in every language</label>
      <p className="small muted">{paused ? 'Translations are paused. Clear the checkbox to add or use translations.' :
        'Leave the language blank for a default translation. Add a language or region to override it.'}</p>
    </> : <>
      <p className="small muted">Choose a voice to hear the pronunciation. Regional rules take priority over general ones.</p>
      <SetupNotice stage="voice" purpose="Listening to a sample"/>
      <DataNote stage="voice"/>
    </>}
    {list.map(e=>editing===e.id ? form(e) : <article key={e.id} data-key={e.id} className="gd-entry">
      <div className="gd-row">
        <span className="gd-lang">{e.language || 'All languages'}</span>
        <IconButton disabled={paused} label={'Edit '+e.text} onClick={()=>setEditing(e.id)}><Pencil size={15}/></IconButton>
        <IconButton label={'Delete '+e.text} onClick={()=>{
          void onChange({...term,[kind]:list.filter(x=>x.id!==e.id)});
          keep(()=>add.current);
        }}><Trash2 size={15}/></IconButton>
      </div>
      <div className="gd-word"><b dir="auto">{e.keep ? 'Keep original spelling' : e.text}</b></div>
      {list.find(x=>localeKey(x.language)===localeKey(e.language))?.id!==e.id &&
        <p role="status">Only the first rule for this language applies. Change the language or delete the duplicate.</p>}
      {e.ipa && <span>IPA · {e.ipa}</span>}
      {e.recording && <audio controls preload="none" aria-label={'Recording of '+term.text} src={e.recording}/>}
      {(e.ipa || e.recording) && source?.manifest.id!=='browser-voice' && <p className="small muted">
        Other voices use the written pronunciation. <a href="#/settings?stage=voice">Choose local English</a> to hear this {e.ipa?'IPA spelling':'recording'} in speech.
      </p>}
      {kind==='say' && source && <Samples {...preview} entry={e}/>}
    </article>)}
    {editing==='new' ? form() : <button ref={add} type="button" className="btn btn-block gd-new"
      disabled={paused || list.length>=TERM_LIMIT.entries} onClick={()=>setEditing('new')}><Plus size={16} aria-hidden="true"/>New {one}</button>}
    {choosing && <VoiceDialog open value={voice} onClose={()=>show(false)} onPick={v=>{pick(v);show(false);}}/>}
  </section>;
}

function Result({term,provider}:{term:Term;provider?:string}) {
  const [name,setName]=useState(term.say[0]?.language || term.translate[0]?.language || '');
  const id=useId();
  const language=locale(name);
  const translation=ruleFor(term.translate,language);
  const written=term.keep || translation?.keep ? term.text : translation?.text;
  const sound=ruleFor(term.say,speechLocale(language,provider));
  const reading = provider==='browser-voice' && sound?.recording ? 'Your recording' :
    provider==='browser-voice' && sound?.ipa ? sound.ipa : sound?.text;
  const choices = new Set([...term.say,...term.translate].map(e=>e.language).filter(Boolean).concat(examples));
  return <div className="gd-result">
    <label className="field"><span>Check the rules for a language</span>
      <input className="input" list={id} value={name} placeholder="All languages" maxLength={TERM_LIMIT.language}
        onChange={event=>setName(event.target.value)}/>
      <datalist id={id}>{[...choices].map(l=><option key={l} value={l}/>)}</datalist>
    </label>
    {language===undefined ? <small>Enter a language or region, such as French or fr-CA.</small> :
      <dl aria-live="polite">
        <div><dt>Written in translation</dt><dd dir="auto">{written || 'Translator decides'}</dd></div>
        <div><dt>Spoken by the voice</dt><dd dir="auto">{reading || 'Voice decides'}</dd></div>
      </dl>}
  </div>;
}

function Samples({term,entry,voice,choose}:Preview & {entry:Entry}) {
  const [text,setText] = useState('This is how we say “'+term.text+'”.');
  const language=locale(entry.language);
  if (language && voice?.providerId==='browser-voice' && !/^en(?:-|$)/.test(language))
    return <p className="small muted">The local voice speaks English. <a href="#/settings?stage=voice">Choose a voice source</a> for {entry.language} to hear the written pronunciation.</p>;
  let matched=false;
  const spoken = pronunciations([{...term,say:[entry]}],entry.language,voice?.providerId,()=>{matched=true;})(text);
  const localSample = entry.recording ? (words:string,signal:AbortSignal,speak:(part:string)=>Promise<Blob>)=>
    withRecordings(words,signal,speak,entry) : undefined;
  const options={voice,language,localSample,onChoose:choose};
  return <div className="gd-phrase">
    <div className="gd-word">
      <PlayVoice {...options} text={spokenRule(entry,voice?.providerId)} label={'Hear '+entry.text}/>
      <span>Hear the word</span>
      <button type="button" className="gd-voice" onClick={choose}>{voice?.name ?? 'Choose voice'}<ChevronDown size={14}/></button>
      <a href="#/settings?stage=voice" className="gd-about" aria-label="Choose a different voice source" title="Choose a different voice source"><Info size={16}/></a>
    </div>
    <span>Hear it in a phrase</span><div>
      <input className="input" aria-label="Phrase to hear" dir="auto" maxLength={300} value={text} onChange={e=>setText(e.target.value)}/>
      <PlayVoice {...options} label="Play phrase" text={matched ? spoken : ''}/>
    </div>
    {!matched && <small>Include “{term.text}” in the phrase to hear this rule.</small>}
  </div>;
}

interface FormProps {
  kind:Kind; entry?:Entry; list:Entry[]; back:()=>HTMLElement|null;
  preview:Preview; canPlay:boolean;
  onSave:(entry:Entry)=>Promise<void>; onCancel:()=>void;
}
function EntryForm({kind,entry,list,back,onSave,onCancel,preview,canPlay}:FormProps) {
  useFocusBack(back);
  const [text,setText] = useState(entry?.text ?? '');
  const [language,setLanguage] = useState(entry?.language ?? '');
  const [keep,setKeep] = useState(!!entry?.keep);
  const [draftId,renew] = useState(()=>crypto.randomUUID());
  const [method,select] = useState(entry?.ipa?'ipa':entry?.recording?'clip':'text');
  const [ipa,spell] = useState(entry?.ipa ?? '');
  const [clip,setClip] = useState(entry?.recording);
  const [permitted,authorize] = useState(!!entry?.recording);
  const capture = useCapture('microphone');
  const task = useTask();
  const id = useId();
  const key = locale(language);
  const duplicate = list.find(r=>r.id!==entry?.id && localeKey(r.language)===key);
  const safeText = keep ? preview.term.text : line(text,TERM_LIMIT.entry) || (method!=='text' ? preview.term.text : '');
  const problem = key===undefined ? 'Choose a language or enter a code such as en-GB.' :
    keep && !key ? 'Choose a language or region, or use the checkbox above for every language.' :
    duplicate ? 'There is already a rule for this language. Edit that rule instead.' :
    method==='ipa' && ipa && !phonemes(ipa) ? 'Check the English IPA spelling or use a written pronunciation.' : '';
  const recording = method==='clip' ? clip : undefined;
  const busy = capture.busy || task.busy;
  const ready = !busy && !problem && safeText && (method!=='ipa' || !!phonemes(ipa)) && (method!=='clip' || !!clip && permitted);
  // Changing a clip gives it a fresh token so saved takes and cached samples are updated.
  const draft:Entry = {
    id:entry && entry.recording===recording ? entry.id : draftId,
    language:key?language.trim():'',text:safeText,...keep && {keep},
    ...method==='ipa' && {ipa:ipa.trim()},...recording && {recording},
  };
  useEffect(()=>{
    if (!capture.active) return;
    const timeout = setTimeout(capture.finish,3900);
    return ()=>clearTimeout(timeout);
  },[capture.active,capture.finish]);
  const accept = (file:Blob) => task.run(async ({signal})=>{
    const data = await shortRecording(file);
    signal.throwIfAborted();
    setClip(data);
    renew(crypto.randomUUID());
    authorize(false);
  });
  const record = async () => {
    const result = await capture.record();
    if (result) await accept(result.blob);
  };
  return <form className="gd-entry" onSubmit={event=>{
    event.preventDefault();
    if (!ready) return;
    void onSave(draft);
  }}>
    <div className="gd-form">
      <label className="field"><span>Language or region</span>
        <input list={id} className="input" maxLength={TERM_LIMIT.language} value={language}
          placeholder="All languages" onChange={e=>setLanguage(e.target.value)}/>
        <datalist id={id}>{examples.map(l=><option key={l} value={l}/>)}</datalist>
      </label>
      <label className="field"><span>{kind==='say'?'Write it the way it sounds':'Translation'}</span>
        <input className="input" dir="auto" autoFocus disabled={keep} maxLength={TERM_LIMIT.entry} value={keep ? preview.term.text : text}
          placeholder={kind==='say'?'For example, kohv':'For example, Anse'} onChange={e=>setText(e.target.value)}/>
      </label>
    </div>
    {kind==='translate' && <label className="pg-check"><input type="checkbox" checked={keep}
      onChange={e=>setKeep(e.target.checked)}/>Keep the original spelling for this language or region</label>}
    {kind==='say' && <label className="field"><span>Pronunciation for the local English voice</span>
      <select className="input" disabled={busy} value={method} onChange={e=>select(e.target.value)}>
        <option value="text">Use the spelling above</option>
        <option value="clip">Use a recording</option>
        <option value="ipa">Advanced · English IPA</option>
      </select>
    </label>}
    {method!=='text' && <p className="small muted">Other voices use the written pronunciation above, or the term itself if left blank. Only that spelling goes to an outside voice service.</p>}
    {method==='ipa' && <label className="field"><span>English IPA</span>
      <input className="input" value={ipa} onChange={e=>spell(e.target.value)} maxLength={80} placeholder="/koʊv/"/>
    </label>}
    {method==='clip' && <>
      <p className="small muted">Record up to four seconds. The clip stays in this browser and is included in your JSON backup and any narration that uses it.</p>
      <div className="pg-row">
        {capture.busy ? <>
          {capture.active && <Button onClick={capture.finish}>Stop · {capture.seconds}s</Button>}
          <Button onClick={capture.discard}>Discard recording</Button>
        </> : <>
          <Button disabled={busy} onClick={()=>void record()}>Record pronunciation</Button>
          <label className="btn pg-file">Choose audio file
            <input type="file" className="sr-only" accept="audio/*" disabled={busy} onChange={e=>{
              const file=e.target.files?.[0]; e.target.value='';
              if (file) void accept(file);
            }}/>
          </label>
        </>}
      </div>
      {task.busy && <small role="status">Preparing your clip…</small>}
      {(capture.error || task.error) && <Notice tone="danger">{capture.error || task.error}</Notice>}
      {clip && <>
        <audio controls src={clip} aria-label="Check the recording"/>
        <label className="pg-check"><input type="checkbox" checked={permitted} onChange={e=>authorize(e.target.checked)}/>This is my voice or I have permission to use it.</label>
      </>}
    </>}
    {problem && <Notice tone="warn">{problem}</Notice>}
    {kind==='say' && ready && canPlay && <Samples {...preview} entry={draft}/>}
    <div className="pg-row"><Button type="submit" variant="primary" disabled={!ready}>Save</Button><Button variant="quiet" onClick={onCancel}>Cancel</Button></div>
  </form>;
}
