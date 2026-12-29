import { ArrowLeft, WandSparkles } from 'lucide-react';
import useUndo from 'use-undo';
import { useState, useRef } from 'react';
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
import { extractNotes, uploaded, manualSlides, readNotes, studioSlide, writtenSlides, withArtwork, type Deck } from './slides/outline.ts';
import { Review } from './slides/review.tsx';
import './slides/slides.css';

const methods = ['From notes','Script writer','Write myself'];
const blank = {idea:'',draft:'',method:methods[0]!,tone:'Natural',audience:'',avatarId:'',length:'',language:'',goal:'',detail:'Concise'};
export default function Slides() {
  const app = useApp(), task = useTask();
  const input = useRef<HTMLInputElement>(null);
  const writing = useRoute().query.get('write') === '1';
  const form = useTabDraft('slides',blank,s=>methods.includes(s.method));
  const {idea,draft,method,tone,audience,avatarId,length,language,goal,detail} = form.draft;
  const [status,setStatus] = useState('');
  const [{present:pending},history] = useUndo<Deck | undefined>(undefined);
  const [index,select] = useState(0);
  const editing = Math.min(index,(pending?.slides.length ?? 1)-1);
  const [reviewing,show] = useState(false);
  const review = (cards:Deck, at=0) => {
    history.reset(cards); select(at); show(true); window.scrollTo(0,0);
  };
  const start = (cards:Deck) => review({...cards,avatarId});
  const picture = (file:File) => task.run(async ({signal})=>{
    if (!pending) return;
    setStatus('Preparing your picture…');
    const { cleanPicture } = await import('./common/photo.ts');
    const picture = await cleanPicture(file);
    signal.throwIfAborted();
    history.set({...pending,slides:pending.slides.map((slide,i)=>i===editing ? {...slide,picture}:slide)});
  });
  const upload = (file?:File, artwork?:Deck) => { if(file) void task.run(async ({signal})=>{
    setStatus('Reading your presentation…');
    const slides = await readDeck(file,signal,setStatus);
    signal.throwIfAborted();
    if (artwork) history.set(withArtwork(artwork, slides));
    else start(uploaded(slides, file.name));
  }); };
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
  const open = (target:SlideOutput) => task.run(async ({signal})=>{
    if (!pending) return;
    const title = pending.title.trim();
    const slides = pending.slides.filter(s=>!s.excluded).map(studioSlide);
    if (target==='powerpoint') {
      setStatus('Preparing PowerPoint…');
      const kit = pending.brandKitId ? await app.store.brandKits.get(pending.brandKitId) : undefined;
      if (pending.brandKitId && !kit) throw Error('This brand was deleted. Remove it and try again.');
      return downloadPowerPoint(title,slides,kit,signal,setStatus);
    }
    setStatus('Building scenes…');
    await openDeck(app.store,title,slides,signal,pending.brandKitId,pending.avatarId,target==='project');
    if (writing && target==='studio') form.clear();
  });
  const writer = method==='Script writer';
  const manual = method==='Write myself';
  return <AppPage name="Narrated slides" title={reviewing?'Review slides':writing?'Generate a Presentation':'Narrated slides'}>
    <p>Turn slides or notes into a presentation you can show, download or narrate as a video.</p>
    <div className="sl-actions">
      <SavedReviews deck={pending} index={editing} onLoad={review} disabled={task.busy}/>
      {pending && reviewing && <div className="sl-controls">
        <Button disabled={task.busy||!history.canUndo} onClick={history.undo}>Undo</Button>
        <Button disabled={task.busy||!history.canRedo} onClick={history.redo}>Redo</Button>
      </div>}
    </div>
    {pending && reviewing ?
      <Review deck={pending} busy={task.busy} change={history.set} artwork={file=>upload(file,pending)}
        picture={file=>void picture(file)} index={editing} select={select}
        open={target=>void open(target)} back={()=>{task.cancel();show(false);}}/> :
      <>
        {pending && <div className="sl-resume">
          <Button onClick={()=>show(true)} disabled={task.busy}>Resume review</Button>
          <small>Starting another review replaces the current slides.</small>
        </div>}
        <div className="sl-controls">
          <AvatarSelect value={avatarId} onChange={avatarId=>form.patch({avatarId})}/>
          <Button disabled={task.busy} onClick={()=>start(manualSlides('Morning light\nSet seedlings near a bright window.\n\nWater slowly\nLet the soil absorb each splash before adding more.'))}>Try a two-slide example</Button>
        </div>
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
