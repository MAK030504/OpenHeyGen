import { ArrowLeft, WandSparkles } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { AppPage } from '../modules/frame.tsx';
import { useRender } from '../modules/common/files.tsx';
import { go, useRoute } from '../router.ts';
import { useApp } from '../services.tsx';
import { CloudUp } from '../shell/icons.tsx';
import { writeSceneList } from './common/draft-text.ts';
import { fileName } from './common/format.ts';
import { cleanPicture } from './common/photo.ts';
import { DataNote, SetupNotice } from './common/sources.tsx';
import { progressText, useTask } from './common/use-task.ts';
import { useToolDraft } from './common/tool-draft.ts';
import { useTabDraft } from './common/tab-draft.ts';
import { openDeck } from './slides/project.ts';
import { renderSlides } from './slides/movie.ts';
import { readDeck } from './slides/read.ts';
import { deck, extractNotes, importSlide, manualSlides, readNotes, selectedSlides, writtenSlides, type Deck } from './slides/outline.ts';
import { Review } from './slides/review.tsx';
import './slides/slides.css';

const methods = ['From notes','Script writer','Write myself'];
const blank = {idea:'',draft:'',method:methods[0]!,tone:'Natural',audience:''};
const example = 'A pocket garden\nChoose a sunny windowsill for your herbs.\n\nPlant the seeds\nFill a small pot with soil and sprinkle a few seeds on top.\n\nWatch for sprouts\nWater gently and turn the pot each week.';
interface SlideDraft { deck: Deck | null; index: number }
export default function Slides() {
  const app = useApp(), task = useTask();
  const [lastTitle, setLastTitle] = useState('');
  const movie = useRender(lastTitle);
  const input = useRef<HTMLInputElement>(null);
  const writing = useRoute().query.get('write') === '1';
  const form = useTabDraft('slides',blank,s=>methods.includes(s.method));
  const {idea,draft,method,tone,audience} = form.draft;
  const [status,setStatus] = useState('');
  const history = useToolDraft<SlideDraft>('slides', {deck:null,index:0});
  const {deck:pending,index} = history.value;
  const [reviewing,show] = useState(true);
  const busy = !history.ready || history.saving || task.busy || movie.busy;
  const save = () => void history.save();
  useEffect(() => {
    if (!pending || !reviewing || busy) return;
    const keys = (event:KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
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
  const review = (cards:Deck) => {
    const start = pending ? history.set : history.replace;
    start({deck:cards,index:0}); show(true); window.scrollTo(0,0);
  };
  const upload = (file?:File) => { if(file) void task.run(async ({signal})=>{
    setStatus('Reading your presentation…');
    const slides = await readDeck(file,signal,setStatus);
    signal.throwIfAborted();
    review(deck(slides.map(importSlide),file.name.replace(/\.[^.]+$/,'')));
  }); };
  const prepare = () => task.run(async ({signal,onProgress})=>{
    setStatus('Preparing slides…');
    if (method==='Write myself') return review(manualSlides(draft));
    if (method==='From notes') return review(extractNotes(idea));
    setStatus('Drafting slides…');
    const instructions = ['Prepare a presentation. Use one scene per slide, with a heading, on-screen text and narration on separate lines.',
      'Tone: '+tone, audience.trim() ? 'Audience: '+audience.trim() : '', idea].filter(Boolean).join('\n');
    const scenes = await writeSceneList(app,instructions,signal,{format:'slides'},onProgress);
    if (scenes.length) review(writtenSlides(scenes));
  });
  const picture = (file:File) => task.run(async ({signal})=>{
    if (!pending) return;
    setStatus('Preparing picture…');
    const picture = await cleanPicture(file);
    signal.throwIfAborted();
    const slides = pending.slides.slice();
    slides[index] = {...slides[index]!,picture,page:false};
    history.set({deck:{...pending,slides},index});
  });
  const open = () => task.run(async ({signal})=>{
    if (!pending) return;
    setStatus('Building scenes…');
    await openDeck(app.store,pending.title.trim(),selectedSlides(pending.slides),signal);
    if (writing) form.clear();
  });
  const writer = method==='Script writer';
  const manual = method==='Write myself';
  return <AppPage name="Narrated slides" title={pending && reviewing?'Review slides':writing?'Generate a Presentation':'Narrated slides'}>
    {history.error && <Notice tone="danger">{history.error}</Notice>}
    {!history.ready ? <p role="status">Opening your slides…</p> : pending && reviewing ? <>
      <div className="sl-resume">
        <Button disabled={busy || !history.canUndo} onClick={history.undo}>Undo</Button>
        <Button disabled={busy || !history.canRedo} onClick={history.redo}>Redo</Button>
        <Button disabled={busy || history.saved} onClick={save}>Save slides</Button>
        <small role="status">{history.saving ? 'Saving…' : history.saved ? 'Saved in this browser.' : 'Save to return to these slides on this device.'}</small>
        <Button disabled={busy} onClick={()=>{
          if (confirm('Remove these slides and the saved slide draft from this browser? Studio projects will stay unchanged.')) void history.clear();
        }}>Discard slides</Button>
      </div>
      <Review deck={pending} index={index} busy={busy}
        select={index=>history.replace({deck:pending,index})}
        change={(deck,index)=>history.set({deck,index})}
        picture={file=>void picture(file)}
        render={mp4=>void movie.render(async (signal,tick)=>{
          const file = await renderSlides(pending.title,selectedSlides(pending.slides),mp4,signal,tick);
          signal.throwIfAborted();
          setLastTitle(fileName(pending.title,'').slice(0,-1));
          return file;
        })}
        open={()=>void open()} back={()=>{task.cancel();show(false);}}/>
      <div aria-label="Last slide export">{movie.status}</div>
    </> :
      <>
        {pending && <div className="sl-resume">
          <Button onClick={()=>show(true)} disabled={busy}>Resume review</Button>
          <small>Starting another review replaces the current slides.</small>
        </div>}
        {!writing ? <>
          <p className="sl-intro">Turn a presentation into a captioned video, or add a voice and presenter in Studio.</p>
          <input type="file" aria-label="Choose presentation" hidden accept=".pptx,.pdf" ref={input} onChange={e=>{upload(e.target.files?.[0]); e.target.value='';}}/>
          <button type="button" className="sl-way" disabled={busy} onClick={()=>input.current?.click()}>
            <i><CloudUp size={42} aria-hidden="true" /></i><span><b>Upload a Presentation</b>
              <small>PowerPoint imports text, speaker notes and one picture per slide into a new layout. Use PDF to keep the original design. Up to 80 slides and 50 MB.</small></span>
          </button>
          <button type="button" className="sl-way sl-new" disabled={busy} onClick={()=>{task.cancel();go('slides?write=1');}}>
            <i><WandSparkles size={42} aria-hidden="true" /></i><span><b>Generate a Presentation</b>
              <small>Summarize your notes locally, use a script writer or write the slides yourself.</small></span>
          </button>
          <div className="sl-resume"><Button disabled={busy} onClick={()=>{task.cancel();review(manualSlides(example));}}>Try the garden example</Button><small>Three editable slides</small></div>
        </> :
        <fieldset className="card sl-panel sl-compose" disabled={task.busy}>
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
              <label className="btn">Import notes<input className="sr-only" type="file" accept=".txt,.md,.markdown,.srt,.vtt" onChange={e=>{
                const file=e.target.files?.[0];e.target.value='';
                if(file) void task.run(async({signal})=>{
                  setStatus('Reading notes…');
                  const notes=await readNotes(file);signal.throwIfAborted();form.patch({idea:notes});
                });
              }}/></label>
              <small>TXT, Markdown, SRT or VTT · 1 MB</small>
            </div>
            {writer ? <>
              <div className="sl-options">
                <label>Audience<input className="input" value={audience} onChange={e=>form.patch({audience:e.target.value})}/></label>
                <label>Tone<select className="input" value={tone} onChange={e=>form.patch({tone:e.target.value})}>
                  {['Natural','Formal','Friendly','Instructional'].map(name=><option key={name}>{name}</option>)}
                </select></label>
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
    {task.busy && <div className="pg-row" role="status">{progressText(task.progress,status)}<Button onClick={()=>{task.cancel();setStatus('');}}>Cancel</Button></div>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </AppPage>;
}
