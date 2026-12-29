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
import { pronunciations } from './apply.ts';
import { locale, localeKey } from './locale.ts';
import { phonemes, spokenRule } from './pronunciation.ts';
import { shortRecording } from './recorded-speech.ts';
import { TERM_LIMIT, type Entry, type Term } from './terms.ts';

type Kind = 'say' | 'translate';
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
  const list = term[kind], one = kind === 'say' ? 'pronunciation' : 'translation';
  const paused = kind==='translate' && term.keep;
  const put = async (e:Entry) => {
    const next = editing==='new' ? [...list,e] : list.map(x=>x.id===editing ? e : x);
    if (await onChange({...term,[kind]:next})) setEditing(null);
  };
  const form = (entry?:Entry) => <EntryForm key={entry?.id ?? 'new'} kind={kind} entry={entry} list={list}
    back={()=>entry ? inItem(entry.id) : add.current} onSave={put} onCancel={()=>setEditing(null)} />;
  return <section ref={ref} className="gd" aria-label={term.text}>
    <div className="gd-top"><h2>{term.text}</h2><IconButton label={'Delete '+term.text} onClick={onDelete}><Trash2 size={18}/></IconButton></div>
    <div className="gd-tabs" role="group" aria-label="Rules of this term">
      {([['say','Pronunciations'],['translate','Translations']] as const).map(([value,label])=>
        <button key={value} type="button" aria-pressed={kind===value} onClick={()=>{setKind(value);setEditing(null);}}>{label}</button>)}
    </div>
    {kind==='translate' ? <>
      <label className="pg-check"><input type="checkbox" checked={term.keep} onChange={e=>{
        setEditing(null);
        void onChange({...term,keep:e.target.checked});
      }}/>Keep the original spelling in every language</label>
      {paused && <p className="small muted">Translations are paused. Clear the checkbox to add or use translations.</p>}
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
      <div className="gd-word"><b>{e.text}</b>
        {kind==='say' && source && <PlayVoice text={spokenRule(e,voice?.providerId)} label={'Hear '+e.text} voice={voice} onChoose={()=>show(true)}/>}
      </div>
      {e.ipa && <span>IPA · {e.ipa}</span>}
      {e.recording && <audio controls preload="none" aria-label={'Recording of '+term.text} src={e.recording}/>}
      {(e.ipa || e.recording) && source?.manifest.id!=='browser-voice' && <p className="small muted">
        Other voices use the written pronunciation. <a href="#/settings?stage=voice">Choose local English</a> to hear this {e.ipa?'IPA spelling':'recording'} in speech.
      </p>}
      {kind==='say' && source && <Phrase term={term} entry={e} voice={voice} choose={()=>show(true)}/>}
    </article>)}
    {editing==='new' ? form() : <button ref={add} type="button" className="btn btn-block gd-new"
      disabled={paused || list.length>=TERM_LIMIT.entries} onClick={()=>setEditing('new')}><Plus size={16} aria-hidden="true"/>New {one}</button>}
    {choosing && <VoiceDialog open value={voice} onClose={()=>show(false)} onPick={v=>{pick(v);show(false);}}/>}
  </section>;
}

function Phrase({term,entry,voice,choose}:{term:Term;entry:Entry;voice:VoiceChoice|null;choose:()=>void}) {
  const [text,setText] = useState('This is how we say “'+term.text+'”.');
  const spoken = pronunciations([{...term,say:[entry]}],entry.language,voice?.providerId)(text);
  return <div className="gd-phrase"><span>Hear it in a phrase</span><div>
    <input className="input" aria-label="Phrase to hear" maxLength={300} value={text} onChange={e=>setText(e.target.value)}/>
    <PlayVoice label="Play phrase" text={spoken} voice={voice} onChoose={choose}/>
    <button type="button" className="gd-voice" onClick={choose}>{voice?.name ?? 'Choose voice'}<ChevronDown size={14}/></button>
    <a href="#/glossary" className="gd-about" aria-label="Where the glossary is used"><Info size={16}/></a>
  </div></div>;
}

interface FormProps {
  kind:Kind; entry?:Entry; list:Entry[]; back:()=>HTMLElement|null;
  onSave:(entry:Entry)=>Promise<void>; onCancel:()=>void;
}
function EntryForm({kind,entry,list,back,onSave,onCancel}:FormProps) {
  useFocusBack(back);
  const [text,setText] = useState(entry?.text ?? '');
  const [language,setLanguage] = useState(entry?.language ?? '');
  const [method,select] = useState(entry?.ipa?'ipa':entry?.recording?'clip':'text');
  const [ipa,spell] = useState(entry?.ipa ?? '');
  const [clip,setClip] = useState(entry?.recording);
  const [permitted,authorize] = useState(!!entry?.recording);
  const capture = useCapture('microphone');
  const task = useTask();
  const id = useId();
  const key = locale(language);
  const duplicate = list.find(r=>r.id!==entry?.id && localeKey(r.language)===key);
  const safeText = line(text,TERM_LIMIT.entry);
  const problem = key===undefined ? 'Choose a language or enter a code such as en-GB.' :
    kind==='translate' && !key ? 'Choose a target language.' :
    duplicate ? 'There is already a rule for this language. Edit that rule instead.' :
    method==='ipa' && ipa && !phonemes(ipa) ? 'Check the English IPA spelling or use a written pronunciation.' : '';
  const recording = method==='clip' ? clip : undefined;
  const busy = capture.busy || task.busy;
  const ready = !busy && !problem && safeText && (method!=='ipa' || !!phonemes(ipa)) && (method!=='clip' || !!clip && permitted);
  useEffect(()=>{
    if (!capture.active) return;
    const timeout = setTimeout(capture.finish,3900);
    return ()=>clearTimeout(timeout);
  },[capture.active,capture.finish]);
  const accept = (file:Blob) => task.run(async ({signal})=>{
    const data = await shortRecording(file);
    signal.throwIfAborted();
    setClip(data);
    authorize(false);
  });
  const record = async () => {
    const result = await capture.record();
    if (result) await accept(result.blob);
  };
  return <form className="gd-entry" onSubmit={event=>{
    event.preventDefault();
    if (!ready) return;
    // A new clip needs its own token so saved takes using the old recording become stale.
    const id = entry && entry.recording===recording ? entry.id : crypto.randomUUID();
    void onSave({id,language:key?language.trim():'',text:safeText,
      ...method==='ipa' && {ipa:ipa.trim()},...recording && {recording}});
  }}>
    <div className="gd-form">
      <label className="field"><span>Language or region</span>
        <input list={id} className="input" maxLength={TERM_LIMIT.language} value={language}
          placeholder={kind==='say'?'All languages':'For example, French'} onChange={e=>setLanguage(e.target.value)}/>
        <datalist id={id}>{[...LANGUAGES,'en-US','en-GB','fr-CA','es-MX'].map(l=><option key={l} value={l}/>)}</datalist>
      </label>
      <label className="field"><span>{kind==='say'?'Write it the way it sounds':'Translation'}</span>
        <input className="input" dir="auto" autoFocus maxLength={TERM_LIMIT.entry} value={text}
          placeholder={kind==='say'?'For example, kohv':'For example, Anse'} onChange={e=>setText(e.target.value)}/>
      </label>
    </div>
    {kind==='say' && <label className="field"><span>Pronunciation for the local English voice</span>
      <select className="input" disabled={busy} value={method} onChange={e=>select(e.target.value)}>
        <option value="text">Use the spelling above</option>
        <option value="clip">Use a recording</option>
        <option value="ipa">Advanced · English IPA</option>
      </select>
    </label>}
    {method!=='text' && <p className="small muted">Keep a written pronunciation above for other voices. Only that spelling goes to an outside voice service.</p>}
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
    <div className="pg-row"><Button type="submit" variant="primary" disabled={!ready}>Save</Button><Button variant="quiet" onClick={onCancel}>Cancel</Button></div>
  </form>;
}
