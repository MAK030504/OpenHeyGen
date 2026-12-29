import { ArrowLeft, WandSparkles } from 'lucide-react';
import { useToolDraft } from './common/tool-draft.ts';
import { useRender } from '../modules/common/files.tsx';
import { fileName } from './common/format.ts';
import { renderSlides } from './slides/movie.ts';
import { useEffect, useState, useRef } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { AppPage } from '../modules/frame.tsx';
import { go, useRoute } from '../router.ts';
import { useApp } from '../services.tsx';
import { CloudUp } from '../shell/icons.tsx';
import { AvatarSelect } from './common/avatar-select.tsx';
import { SavedReviews } from './slides/history.tsx';
import { writeSceneList } from './common/draft-text.ts';
import { DataNote, SetupNotice } from './common/sources.tsx';
import { useTask } from './common/use-task.ts';
import { useTabDraft } from './common/tab-draft.ts';
import { openDeck } from './slides/project.ts';
import { downloadPowerPoint, type SlideOutput } from './slides/adapter.tsx';
import { documentNotes, readDeck } from './slides/read.ts';
import { extractNotes, uploaded, manualSlides, readNotes, selectedSlides, writtenSlides, withArtwork, type Deck } from './slides/outline.ts';
import { Review } from './slides/review.tsx';
import './slides/slides.css';

const methods = ['From notes','Script writer','Write myself'];
const blank = {idea:'',draft:'',method:methods[0]!,tone:'Natural',audience:'',avatarId:'',length:'',language:'',goal:'',detail:'Concise'};
interface SlideDraft { deck: Deck | null; index: number }
export default function Slides() {
  const app = useApp(), task = useTask();
  const [lastTitle, setLastTitle] = useState('');
  const [olderMovie, markOlder] = useState(false);
  const movie = useRender(lastTitle);
  const input = useRef<HTMLInputElement>(null);
  const writing = useRoute().query.get('write') === '1';
  const form = useTabDraft('slides',blank,s=>methods.includes(s.method));
  const {idea,draft,method,tone,audience,avatarId,length,language,goal,detail} = form.draft;
  const [status,setStatus] = useState('');
  const history = useToolDraft<SlideDraft>('slides', {deck:null,index:0});
  const {deck:pending,index} = history.value;
  useEffect(()=>{ markOlder(true); },[pending]);
  const [reviewing,show] = useState(true);
  const busy = !history.ready || history.saving || task.busy || movie.busy;
  const save = () => void history.save();
  useEffect(() => {
    if (!pending || !reviewing || busy) return;
    const keys = (event:KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      if (!['z','y','s'].includes(key)) return;
      event.preventDefault();
      if (key === 's') save();
      else if (key === 'y' || event.shiftKey) history.redo();
      else history.undo();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  const editing = Math.min(index,(pending?.slides.length ?? 1)-1);
  const change = (deck: Deck, at=editing) => history.set({deck,index:at});
  const review = (cards:Deck, at=0) => {
    const start = pending ? history.set : history.replace;
    start({deck:cards,index:at}); show(true); window.scrollTo(0,0);
  };
  const start = (cards:Deck) => review({...cards,avatarId});
  const picture = (file:File) => task.run(async ({signal})=>{
    if (!pending) return;
    setStatus('Preparing your picture…');
    const { cleanPicture } = await import('./common/photo.ts');
    const picture = await cleanPicture(file);
    signal.throwIfAborted();
    change({...pending,slides:pending.slides.map((slide,i)=>i===editing ? {...slide,picture}:slide)});
  });
  const upload = (file?:File, artwork?:Deck) => { if(file) void task.run(async ({signal})=>{
    setStatus('Reading your presentation…');
    const slides = await readDeck(file,signal,setStatus);
    signal.throwIfAborted();
    if (artwork) change(withArtwork(artwork, slides));
    else start(uploaded(slides, file.name));
  }); };
  const narrate = (text:string) => task.run(async ({signal})=>{
    if (!pending) return;
    setStatus('Drafting narration for slide '+(editing+1)+'…');
    const lines = await writeSceneList(app,
      'Write one short spoken paragraph in the same language as this slide. Use only the facts below. Return the narration alone.\n\n'+text,
      signal,{targetSeconds:pending.slides[editing]?.seconds},progress=>{ if (!signal.aborted && progress.note) setStatus(progress.note); });
    signal.throwIfAborted();
    if (lines.length) change({...pending,slides:pending.slides.map((slide,i)=>i===editing ? {...slide,script:lines.join('\n')} : slide)});
  });
  const prepare = () => task.run(async ({signal})=>{
    setStatus('Preparing slides…');
    if (method==='Write myself') return start(manualSlides(draft));
    if (method==='From notes') return start(extractNotes(idea));
    setStatus('Drafting slides…');
    const local = app.bound('script')?.adapter.manifest.id==='browser-writer';
    const instructions = [local?'Write a short presentation in '+(length || 'three')+' sentences about the following topic.':'Prepare a presentation. Use one scene per slide, with a heading, on-screen text and narration on separate lines.',
      'Tone: '+tone, audience.trim() ? 'Audience: '+audience.trim() : '',
      !local && length && 'Requested slide count: '+length,
      !local && language.trim() && 'Language: '+language.trim(),
      goal.trim() && 'Goal: '+goal.trim(), 'Detail: '+detail, idea].filter(Boolean).join('\n');
    const scenes = await writeSceneList(app,instructions,signal,{format:'slides'},p=>setStatus(p.note||'Drafting slides…'));
    if (scenes.length) start(writtenSlides(scenes));
  });
  const keepReview = async (signal:AbortSignal) => {
    const saved = history.saved || await history.save();
    signal.throwIfAborted();
    return saved || confirm('Your review could not be saved. Leave this page and lose the unsaved slide edits?');
  };
  const leave = (href:string) => task.run(async ({signal})=>{
    setStatus('Saving your slide review…');
    const route = location.hash;
    const saved = history.saved || await history.save();
    signal.throwIfAborted();
    if (saved && location.hash === route) location.hash = href;
  });
  const open = (target:SlideOutput) => task.run(async ({signal})=>{
    if (!pending) return;
    if (target==='powerpoint') {
      setStatus('Preparing PowerPoint…');
      const kit = pending.brandKitId ? await app.store.brandKits.get(pending.brandKitId) : undefined;
      if (pending.brandKitId && !kit) throw Error('This brand was deleted. Remove it and try again.');
      return downloadPowerPoint(pending.title.trim(),selectedSlides(pending.slides),kit,signal,setStatus);
    }
    if (target==='studio') {
      setStatus('Saving your slide review…');
      if (!await keepReview(signal)) return;
    }
    setStatus('Building scenes…');
    await openDeck(app.store,pending,signal,target==='project');
    if (writing && target==='studio') form.clear();
  });
  const writer = method==='Script writer';
  const manual = method==='Write myself';
  return <AppPage className="sl-page" name="Narrated slides" title={pending && reviewing?'Review slides':writing?'Generate a Presentation':'Narrated slides'}>
    <p className="sl-intro">Turn a PowerPoint, PDF or notes into slides you can present, download or narrate as a video.</p>
    {history.error && <Notice tone="danger">{history.error}</Notice>}
    <div className="sl-actions">
      <SavedReviews deck={pending??undefined} index={editing} onLoad={review} disabled={busy}/>
    </div>
    {!history.ready ? <p role="status">Opening your slides…</p> : pending && reviewing ? <>
      <div className="sl-resume">
        <Button disabled={busy || !history.canUndo} onClick={history.undo}>Undo</Button>
        <Button disabled={busy || !history.canRedo} onClick={history.redo}>Redo</Button>
        <Button disabled={busy || history.saved} onClick={save}>Save slides</Button>
        <Button disabled={busy} onClick={()=>void leave('#/apps?return=1')}>Save and close</Button>
        <small role="status">{history.saving ? 'Saving…' : history.saved ? 'Saved in this browser.' : 'Save to return to these slides on this device.'}</small>
        <Button disabled={busy} onClick={()=>{
          if (confirm('Remove these slides and the saved slide draft from this browser? Studio projects will stay unchanged.')) void history.clear();
        }}>Discard slides</Button>
      </div>
      <Review deck={pending} busy={busy} change={change} artwork={file=>upload(file,pending)}
        picture={file=>void picture(file)} narrate={text=>void narrate(text)} leave={href=>void leave(href)}
        index={editing} select={index=>history.replace({deck:pending,index})}
        render={(mp4,kit)=>void movie.render(async (signal,tick)=>{
          const file = await renderSlides(pending,mp4,signal,tick,kit);
          signal.throwIfAborted();
          setLastTitle(fileName(pending.title,'').slice(0,-1));
          markOlder(false);
          return file;
        })}
        open={target=>void open(target)} back={()=>{task.cancel();show(false);}}/>
      <div aria-label="Last slide export">
        {lastTitle && olderMovie && <p role="status">The video below is an earlier export. Export again to include your latest edits.</p>}
        {movie.status}
      </div>
    </> :
      <>
        {pending && <div className="sl-resume">
          <Button onClick={()=>show(true)} disabled={busy}>Resume review</Button>
          <small>Starting another review replaces the current slides.</small>
        </div>}
        <div className="sl-controls">
          <AvatarSelect value={avatarId} onChange={avatarId=>form.patch({avatarId})}/>
          <Button disabled={busy} onClick={()=>start(manualSlides('Morning light\nSet seedlings near a bright window.\n\nWater slowly\nLet the soil absorb each splash before adding more.'))}>Try a two-slide example</Button>
        </div>
        {!writing ? <>
          <input type="file" aria-label="Choose presentation" hidden accept=".pptx,.pdf" ref={input} onChange={e=>{upload(e.target.files?.[0]); e.target.value='';}}/>
          <button type="button" className="sl-way" disabled={busy} onClick={()=>input.current?.click()}
            onDragOver={event=>event.preventDefault()} onDrop={event=>{
              event.preventDefault();
              if (busy) return;
              if (event.dataTransfer.files.length!==1) task.fail('Drop one PowerPoint or PDF file at a time.');
              else upload(event.dataTransfer.files[0]);
            }}>
            <i><CloudUp size={42} aria-hidden="true" /></i><span><b>Upload a Presentation</b>
              <small>Choose or drop a PPTX to edit the text and speaker notes. Use PDF to keep the original layout. Up to 80 slides and 50 MB.</small></span>
          </button>
          <button type="button" className="sl-way sl-new" disabled={busy} onClick={()=>{task.cancel();go('slides?write=1');}}>
            <i><WandSparkles size={42} aria-hidden="true" /></i><span><b>Generate a Presentation</b>
              <small>Summarize your notes locally, use a script writer or write the slides yourself.</small></span>
          </button>
        </> :
        <fieldset className="card sl-panel sl-compose" disabled={busy}>
          <a href="#/slides" onClick={()=>task.cancel()}><ArrowLeft size={16}/> Presentation options</a>
          <div className="sl-methods">
            {methods.map(name=><button key={name} aria-pressed={method===name} onClick={()=>{task.cancel();form.patch({method:name});}}>{name}</button>)}
          </div>
          {manual ? <label>Slide text<textarea className="input" rows={8} placeholder="Start with a heading. Add supporting text below it. Leave a blank line between slides." value={draft} onChange={e=>form.patch({draft:e.target.value})}/></label>
          : <>
            <label>{writer?'Topic or notes':'Presentation notes'}
              <textarea className="input" rows={6} value={idea} placeholder={writer?'Describe your presentation':'Add at least two sentences. A blank line starts a new slide. Markdown headings are supported.'}
                onChange={e=>form.patch({idea:e.target.value})}/>
            </label>
            <div className="sl-resume">
              <label className="btn">Import notes<input className="sr-only" type="file" accept=".txt,.md,.markdown,.srt,.vtt,.pdf,.docx" onChange={e=>{
                const file=e.target.files?.[0];e.target.value='';
                if(file) void task.run(async({signal})=>{
                  setStatus('Reading notes…');
                  const notes=/\.(docx|pdf)$/i.test(file.name)?await documentNotes(file,signal,setStatus):await readNotes(file);
                  signal.throwIfAborted();form.patch({idea:writer?[idea.trim(),notes].filter(Boolean).join('\n\n'):notes});
                });
              }}/></label>
              <small>TXT, Markdown, SRT or VTT up to 1 MB. PDF or Word text up to 50 MB.</small>
            </div>
            {writer ? <>
              <div className="sl-options">
                <label>Audience<input className="input" value={audience} onChange={e=>form.patch({audience:e.target.value})}/></label>
                <label>Tone<select className="input" value={tone} onChange={e=>form.patch({tone:e.target.value})}>
                  {['Natural','Formal','Friendly','Instructional'].map(name=><option key={name}>{name}</option>)}
                </select></label>
                <label>Goal<input className="input" value={goal} onChange={e=>form.patch({goal:e.target.value})}/></label>
                <label>Requested slides<select className="input" value={length} onChange={e=>form.patch({length:e.target.value})}>
                  <option value="">Automatic</option>{[2,3,4,5,6,8,10,12].map(n=><option key={n}>{n}</option>)}
                </select></label>
                <label>Detail<select className="input" value={detail} onChange={e=>form.patch({detail:e.target.value})}>
                  {['Concise','One key point per slide','Detailed with examples'].map(v=><option key={v}>{v}</option>)}
                </select></label>
                {app.bound('script')?.adapter.manifest.id==='browser-writer' ? <small>Local drafts are in English. The writer may vary the number of slides.</small> :
                  <label>Output language<input className="input" placeholder="Same as notes" value={language} onChange={e=>form.patch({language:e.target.value})}/></label>}
              </div>
              <DataNote stage="script"/><SetupNotice stage="script" purpose="Writing from a topic"/>
            </> : <p className="small muted">Your browser selects key sentences for the screen and keeps the full notes for narration. Nothing is uploaded.</p>}
          </>}
          <div className="sl-actions">
            <Button onClick={form.clear}>Clear inputs</Button>
            <Button variant="primary" disabled={!(manual?draft:idea).trim()||(writer&&!app.bound('script'))} onClick={()=>void prepare()}>
              {writer?'Draft slides':manual?'Review slides':'Summarize notes'}
            </Button>
          </div>
        </fieldset>}
      </>}
    {task.busy && <div className="pg-row" role="status">{status}<Button onClick={()=>{task.cancel();setStatus('');}}>Cancel</Button></div>}
    {task.warning && <Notice tone="warn">{task.warning}</Notice>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </AppPage>;
}
