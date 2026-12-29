import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { useFile, type Media } from '../../modules/common/files.tsx';
import { ExampleFile } from '../../modules/common/example-file.tsx';
import { EditBar, OpenEdit, useEdits } from '../../modules/common/edits.tsx';
import { voiceSample, type DubCue, type DubOptions } from './dubbing.ts';
import { SourceTiming } from './source.tsx';
import { ModelStorage } from './model-storage.tsx';
import { Visuals } from './visuals.tsx';
import { paintRegions, type Region } from './regions.ts';
import { Proofread } from './proofread.tsx';
import { LANGUAGES } from '../common/languages.ts';
import { useTask, progressText } from '../common/use-task.ts';
import { publicFile } from '../common/public-file.ts';
import { readTimed } from './timed.ts';
import type { SpeechPart } from '../common/transcribe.ts';
import { TranscribeButton } from '../common/transcribe-button.tsx';
import { canTranslateHere, copyForLanguage, localMessage, planReview, translateText } from './text.ts';

const LocalDubbing = lazy(() => import('./local-dubbing.tsx'));
type Transcript = { words:SpeechPart[]; language:string; aligned?:boolean };
interface VideoDraft {
  cues: DubCue[];
  results: Record<string,DubCue[]>;
  options: Record<string,DubOptions>;
  titles?: Record<string,Region[]>;
  active: string;
  transcript?: Transcript;
}
interface LanguageSettings {original:string; languages:string[]}
interface Saved extends LanguageSettings {media: Media; draft: VideoDraft; time:number; dubbingOpen?:boolean}
const empty = (cues:DubCue[]=[]):VideoDraft=>({cues,results:{},options:{},active:'',transcript:undefined});

function reopen(draft: VideoDraft): VideoDraft {
  const results = draft.results ?? {};
  const options = draft.options ?? {};
  // Early drafts used source row numbers. Resolve them before another edit can move the rows.
  for (const {samples} of Object.values(options)) {
    if (!samples) continue;
    for (const [name, value] of Object.entries(samples)) {
      if (typeof value !== 'number') continue;
      const source = draft.cues[value];
      if (source) samples[name] = voiceSample(source);
      else delete samples[name];
    }
  }
  const active = Object.hasOwn(results, draft.active) && Array.isArray(results[draft.active]) ? draft.active : '';
  return {...draft, results, options, active};
}

export function useVideoTranslation(original:string, languages:string[], restore:(settings:LanguageSettings)=>void,
  initial?:Media, subtitles?:string) {
  const f = useFile(undefined, initial), app = useApp(), task = useTask(), source = app.bound('translate');
  const [seed] = useState(() => {
    if (!initial || !subtitles) return empty();
    try { return empty(readTimed(subtitles,'captions.srt',initial.seconds)); }
    catch { return empty(); }
  });
  const edits = useEdits(seed);
  const {cues,results,options,active,transcript} = edits.value;
  const [transcribing,processing] = useState(false);
  const [dubbing,setDubbing] = useState(false);
  const [recording,setRecording] = useState(false);
  const [dubbingOpen,showDubbing] = useState(false);
  const [drawing,setDrawing] = useState(false);
  const busy = transcribing || task.busy || dubbing || drawing || recording;
  const titles = edits.value.titles ?? {};
  const target = active || (languages.length===1 ? languages[0]! : '');
  const regions = Object.hasOwn(titles,target) ? titles[target]! : undefined;
  const paintText = useMemo(()=>regions?.length ? paintRegions(regions) : undefined,[regions]);
  const video = useRef<HTMLVideoElement>(null);
  const sampleEnd = useRef<number | undefined>(undefined);
  const opening = useRef<Saved | undefined>(undefined);
  const resume = useRef(0);
  const rows = active ? results[active]! : cues;
  const media = f.media;
  // A rejected video must never leave the saved voices attached to the next upload.
  useLayoutEffect(() => {
    const saved = opening.current;
    if (!media || !saved) return;
    opening.current = undefined;
    if (media.blob !== saved.media.blob) return;
    resume.current = Math.max(0, Math.min(media.seconds, saved.time || 0));
    edits.reset(saved.draft);
    showDubbing(saved.dubbingOpen ?? false);
    restore({original:saved.original,languages:saved.languages});
  }, [media]);
  const from = original || transcript?.language || '';
  const pending = languages.filter(language=>!Object.hasOwn(results,language));
  const targets = pending.length ? pending : languages;
  const local = canTranslateHere(from,targets);
  const ready = !!(source?.adapter.translate || local) && !!languages.length && !!cues.length && !busy;
  const translate = (here=!source?.adapter.translate) =>
    task.run(async ctx => {
      if (!ready) return;
      const provider = here ? null : source;
      const plans = targets.map(language=>({language,...planReview(cues,Object.hasOwn(results,language)?results[language]:undefined)}));
      const count = plans.reduce((sum,p)=>sum+p.lines.length,0);
      if (!count) throw Error('All selected cues are locked. Unlock a cue to translate it again.');
      if (targets.some(l=>Object.hasOwn(results,l)) &&
        !confirm('Replace the unlocked cues and recordings in the selected languages? Locked cues stay as reviewed.')) return;
      if (here && !confirm(localMessage)) return;
      if (provider?.adapter.manifest.location === 'remote' &&
        !confirm(`Send ${count} subtitle lines to ${provider.adapter.manifest.name} for ${targets.join(', ')}? The charge is unknown. Your video stays here.`)) return;
      let next = results;
      for (const plan of plans) {
        if (!plan.lines.length) continue;
        const values = await translateText(plan.lines,from,plan.language,provider,ctx);
        ctx.signal.throwIfAborted();
        next = {...next,[plan.language]:plan.apply(values)};
        edits.patch({results:next,active:plan.language});
      }
    });
  const link = () => {
    const address = prompt(
      'Paste a direct HTTPS link to a video you have rights to use. Your browser will request the file without credentials.',
    );
    if (address)
      void task.run(async ({ signal }) => {
        const blob = await publicFile(address, 512, signal);
        await f.load(blob, new URL(address).hostname);
      });
  };
  const example = <ExampleFile load={async (file,name)=>{
    await f.load(file,name);
    restore({original:'English',languages:['Spanish']});
  }} />;
  const remove = () => {
    task.cancel();
    edits.reset(empty());
    showDubbing(false);
    opening.current=undefined;
    sampleEnd.current=undefined;
    resume.current=0;
    f.reset();
  };
  const load = (file: File,target=false) =>
    task.run(async ({signal}) => {
      if (file.size > 2 * 1024 ** 2) throw Error('Choose a subtitle file under 2 MB.');
      const list = readTimed(await file.text(), file.name, media!.seconds);
      signal.throwIfAborted();
      if (target && active) {
        if (!confirm(`Replace all ${active} cues and recordings with this reviewed script? The new lines will be locked.`)) return;
        const reviewed = list.map(row=>({...row,locked:true}));
        edits.patch({results:{...results,[active]:reviewed}});
      } else if (!cues.length || confirm('Replace all existing cues and recordings with the new script?')) edits.patch(empty(list));
    });
  const edit = (list:DubCue[]) => edits.patch(active ? {results:{...results,[active]:list}} : {cues:list});
  const setOptions = (value:DubOptions) => edits.patch({options:{...options,[active]:value}});
  const seek = (seconds:number, end?:number) => {
    const player = video.current;
    if (!player) return;
    sampleEnd.current=end;
    player.currentTime=seconds;
    if (end !== undefined) void player.play().catch(error => {
      if (error.name !== 'AbortError') task.fail('The sample could not play. Check the sound in the original video.');
    });
  };
  const open = <OpenEdit<Saved> id="translation" disabled={busy} load={async saved=>{
    if (!saved?.draft || !Array.isArray(saved.draft.cues) || !Array.isArray(saved.languages) || !(saved.media?.blob instanceof Blob))
      throw Error('Could not read the saved video.');
    opening.current = {...saved, draft:reopen(saved.draft)};
    await f.load(saved.media.blob,saved.media.name);
  }} />;
  const work = <>
    {f.input}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    {task.busy && <div className="pg-row"><span role="status">{progressText(task.progress,'Reading your file…')}</span>
      <Button onClick={task.cancel}>Cancel</Button></div>}
  </>;
  const view = media ? (
    <section className="tr-card" aria-label="Source video">
      <div className="tr-top">
        <h2>{media.name}</h2>
        <Button disabled={busy} onClick={remove}>Choose something else</Button>
      </div>
      <SourceTiming media={media} />
      <video controls playsInline src={f.url || undefined} ref={video}
        onPause={()=>{sampleEnd.current=undefined;}}
        onTimeUpdate={e=>{
          if (sampleEnd.current !== undefined && e.currentTarget.currentTime >= sampleEnd.current) e.currentTarget.pause();
        }}
        onLoadedMetadata={e=>{if (resume.current) e.currentTarget.currentTime=resume.current; resume.current=0;}}
        style={{width:'100%',maxHeight:360,background:'#111',borderRadius:12}} />
      <div>
        <EditBar edits={edits} id="translation" disabled={busy}
          data={{media,draft:edits.value,original,languages,dubbingOpen,get time(){return video.current?.currentTime ?? 0;}}} />
        <p className="small muted">Save one draft here, including the source, translations and recordings. This replaces the previous saved draft in this browser.</p>
      </div>
      <Visuals key={target} video={video} media={media} regions={regions ?? []} paint={paintText} from={from} target={target}
        onEdit={value=>edits.patch({titles:{...titles,[target]:value}})} disabled={transcribing||task.busy||dubbing||recording}
        onBusy={setDrawing} />
      <div className="pg-row">
        <label className="btn pg-file">
          Import subtitles or script
          <input type="file" aria-label="Import subtitles or script" className="sr-only" disabled={busy}
            accept=".srt,.vtt,.txt,.md" onChange={(e)=>{
              const file=e.target.files?.[0];
              if (file) void load(file);
              e.target.value='';
            }} />
        </label>
        <TranscribeButton media={media} onCues={list=>edits.patch(empty(list))} disabled={task.busy||dubbing||drawing||recording} language={original}
          onBusy={processing} onWords={(words,language,list)=>edits.patch({...empty(list),transcript:{words,language}})} />
      </div>
      <p className="small muted">Automatic transcription runs on this device. Whisper Tiny downloads 44 MB on first use.
        Choose the original language above or let Whisper detect it.</p>
      <ModelStorage busy={busy} />
      <details className="tr-visuals" open={dubbingOpen} onToggle={e=>showDubbing(e.currentTarget.open)}>
        <summary>Dub with original voices on your computer{recording && !dubbingOpen && ' · Working · Open to cancel'}</summary>
        {(dubbingOpen || recording) && <Suspense fallback={<p role="status">Opening dubbing…</p>}>
          <LocalDubbing media={media} source={cues} rows={rows} original={original} target={active}
            options={options[active]} setOptions={setOptions} edit={edit} seek={seek} onBusy={setRecording}
            disabled={transcribing || task.busy || drawing || dubbing}
            transcript={(words,language,list,aligned)=>edits.patch({...empty(list),transcript:{words,language,aligned}})} />
        </Suspense>}
      </details>
      {transcript && <details className="tr-words">
        <summary>{transcript.language} · {transcript.words.length} word timings{transcript.aligned && ' · refined'}</summary>
        <p className="small muted">Original transcript. Select a word to check its timing in the video.</p>
        {transcript.words.map(({text,timestamp:[start,end]},i)=>
          <Button key={i} disabled={start===null} onClick={()=>{if(start!==null) seek(start);}}>
            {text.trim()} <small>{start?.toFixed(2) ?? '…'}–{end?.toFixed(2) ?? '…'} s</small>
          </Button>)}
      </details>}
      {!cues.length && initial === media && subtitles ? <Notice tone="warn">The saved captions could not be loaded. Import a caption file or transcribe this video.</Notice> : null}
      <p className="small muted">
        SRT and WebVTT keep their times. TXT and Markdown divide the video by paragraph length.
      </p>
      {rows.length ? (
        <>
          <p className="small muted">English to Spanish works on this device with a 120 MB download on first use.
            {' '}{source?.adapter.translate ? `Translate uses ${source.adapter.manifest.name}.` :
            <>For other languages, <a href="#/settings?stage=translate">connect a translation source</a> or edit a manual copy.</>}
          </p>
          {pending.length>0 && pending.length<languages.length && <small>
            Translate will add {pending.join(', ')} and keep your existing drafts.
          </small>}
          {source?.adapter.translate && local && <Button disabled={!ready} onClick={()=>void translate(true)}>Translate on this device</Button>}
          <div className="tr-pills">
            {['', ...Object.keys(results)].map(key=>(
              <button key={key} disabled={busy} aria-pressed={active === key} onClick={()=>edits.patch({active:key})}>
                {key || 'Original'}
              </button>
            ))}
          </div>
          <label className="field">Create a manual translation
            <select className="input" disabled={busy} value="" onChange={e => {
              const target = e.target.value;
              if (target) edits.patch({results:{...results,[target]:cues.map(copyForLanguage)},active:target});
            }}>
              <option value="">Copy the original and edit locally…</option>
              {LANGUAGES.filter(l=>!Object.hasOwn(results,l) && l!==from).map(l=><option key={l}>{l}</option>)}
            </select>
          </label>
          {active && <div className="pg-row">
            <label className="btn pg-file">Import reviewed {active} subtitles
              <input className="sr-only" type="file" disabled={busy} accept=".srt,.vtt" onChange={e=>{
                const file=e.target.files?.[0];
                if(file) void load(file,true);
                e.target.value='';
              }} />
            </label>
            <span className="small muted">Lock the exact text and timing from SRT or WebVTT.</span>
          </div>}
          {Object.keys(results).length > 0 && <p className="small muted">Each language has independent cues. A new source script clears all languages.</p>}
          <Proofread key={active} rows={rows} media={media} language={active || from} disabled={transcribing || task.busy || drawing || recording}
            paintText={paintText}
            options={options[active]} setOptions={setOptions} onBusy={setDubbing}
            edit={edit} seek={seek} />
        </>
      ) : null}
    </section>
  ) : null;
  return {...f, view, ready, translate, link, work, remove, open, busy, example};
}
