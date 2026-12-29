import { ArrowLeft, WandSparkles } from 'lucide-react';
import { useState, useRef } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { AppPage } from '../modules/frame.tsx';
import { go, useRoute } from '../router.ts';
import { useApp } from '../services.tsx';
import { CloudUp } from '../shell/icons.tsx';
import { writeSceneList } from './common/draft-text.ts';
import { DataNote, SetupNotice } from './common/sources.tsx';
import { useTask } from './common/use-task.ts';
import { useTabDraft } from './common/tab-draft.ts';
import { openDeck } from './slides/project.ts';
import { readDeck } from './slides/read.ts';
import { deck, extractNotes, importSlide, manualSlides, readNotes, studioSlide, writtenSlides, type Deck } from './slides/outline.ts';
import { Review } from './slides/review.tsx';
import './slides/slides.css';

const methods = ['From notes','Script writer','Write myself'];
const blank = {idea:'',draft:'',method:methods[0]!,tone:'Natural',audience:''};
export default function Slides() {
  const app = useApp(), task = useTask();
  const input = useRef<HTMLInputElement>(null);
  const writing = useRoute().query.get('write') === '1';
  const form = useTabDraft('slides',blank,s=>methods.includes(s.method));
  const {idea,draft,method,tone,audience} = form.draft;
  const [status,setStatus] = useState('');
  const [pending,setDeck] = useState<Deck>();
  const [reviewing,show] = useState(false);
  const review = (cards:Deck) => {
    setDeck(cards); show(true); window.scrollTo(0,0);
  };
  const upload = (file?:File) => { if(file) void task.run(async ({signal})=>{
    setStatus('Reading your presentation…');
    const slides = await readDeck(file,signal,setStatus);
    signal.throwIfAborted();
    review(deck(slides.map(importSlide),file.name.replace(/\.[^.]+$/,'')));
  }); };
  const prepare = () => task.run(async ({signal})=>{
    setStatus('Preparing slides…');
    if (method==='Write myself') return review(manualSlides(draft));
    if (method==='From notes') return review(extractNotes(idea));
    setStatus('Drafting slides…');
    const instructions = ['Prepare a presentation. Use one scene per slide, with a heading, on-screen text and narration on separate lines.',
      'Tone: '+tone, audience.trim() ? 'Audience: '+audience.trim() : '', idea].filter(Boolean).join('\n');
    const scenes = await writeSceneList(app,instructions,signal,{format:'slides'});
    if (scenes.length) review(writtenSlides(scenes));
  });
  const open = () => task.run(async ({signal})=>{
    if (!pending) return;
    setStatus('Building scenes…');
    await openDeck(app.store,pending.title.trim(),pending.slides.map(studioSlide),signal);
    if (writing) form.clear();
  });
  const writer = method==='Script writer';
  const manual = method==='Write myself';
  return <AppPage name="PPT/PDF to Video" title={reviewing?'Review slides':writing?'Generate a Presentation':'PPT/PDF to Video'}>
    {pending && reviewing ?
      <Review deck={pending} busy={task.busy} change={setDeck} open={()=>void open()} back={()=>{task.cancel();show(false);}}/> :
      <>
        {pending && <div className="sl-resume">
          <Button onClick={()=>review(pending)} disabled={task.busy}>Resume review</Button>
          <small>Starting another review replaces the current slides.</small>
        </div>}
        {!writing ? <>
          <input type="file" aria-label="Choose presentation" hidden accept=".pptx,.pdf" ref={input} onChange={e=>{upload(e.target.files?.[0]); e.target.value='';}}/>
          <button type="button" className="sl-way" disabled={task.busy} onClick={()=>input.current?.click()}>
            <i><CloudUp size={42} aria-hidden="true" /></i><span><b>Upload a Presentation</b>
              <small>Review PDF pages or editable PPTX slides and speaker notes before opening Studio. Use PDF for complex layouts. Up to 80 slides and 50 MB.</small></span>
          </button>
          <button type="button" className="sl-way sl-new" disabled={task.busy} onClick={()=>{task.cancel();go('slides?write=1');}}>
            <i><WandSparkles size={42} aria-hidden="true" /></i><span><b>Generate a Presentation</b>
              <small>Summarize your notes locally, use a script writer or write the slides yourself.</small></span>
          </button>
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
    {task.busy && <div className="pg-row" role="status">{status}<Button onClick={()=>{task.cancel();setStatus('');}}>Cancel</Button></div>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </AppPage>;
}
