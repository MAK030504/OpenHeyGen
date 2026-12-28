import { WandSparkles } from 'lucide-react';
import { useState,useRef } from 'react';
import { Button,Notice } from '@openheygen/ui-theme';
import { AppPage } from '../modules/frame.tsx';
import { useApp } from '../services.tsx';
import { CloudUp } from '../shell/icons.tsx';
import { writeDraft, readDocument } from './common/draft-text.ts';
import { parseScript, titleFrom } from './common/script-text.ts';
import { DataNote,SetupNotice } from './common/sources.tsx';
import { useTask } from './common/use-task.ts';
import { openDeck } from './slides/project.ts';
import { readDeck } from './slides/read.ts';
import './slides/slides.css';

export default function Slides() {
  const app = useApp(), task = useTask();
  const input = useRef<HTMLInputElement>(null);
  const [idea,setIdea] = useState(''), [draft,setDraft] = useState(''), [writing,setWriting] = useState(false);
  const [status,setStatus] = useState('');
  const upload = (file?:File) => { if(file) void task.run(async ({signal})=>{
    setStatus('Reading your presentation…');
    const slides = await readDeck(file,signal,setStatus);
    setStatus('Saving scenes…');
    await openDeck(app.store,file.name.replace(/\.[^.]+$/,''),slides,signal);
  }); };
  const write = () => task.run(async ({signal})=>{
    setStatus('Drafting slides…');
    const result = await writeDraft(app,'Prepare a presentation. Use one scene per slide, with a short heading on the first line and spoken supporting text below. Topic: '+idea,signal);
    if(result) setDraft(result);
  });
  const make = () => task.run(async ({signal})=>{
    setStatus('Building slides…');
    const slides = draft.trim().split(/\n\s*\n/).map(text=>({text,script:text.split('\n').slice(1).join(' ').trim() || text}));
    await openDeck(app.store,titleFrom(draft),slides,signal);
  });
  return <AppPage title="PPT/PDF to Video">
    <input type="file" hidden accept=".pptx,.pdf" ref={input} onChange={e=>{upload(e.target.files?.[0]); e.target.value='';}} />
    <button type="button" className="sl-way" disabled={task.busy} onClick={()=>input.current?.click()}><i><CloudUp size={42} aria-hidden="true" /></i><span><b>Upload a Presentation</b><small>PDF keeps each page as a picture. PPTX rebuilds editable text, the first picture and speaker notes. Use PDF for complex layouts. Up to 80 slides and 50 MB.</small></span></button>
    <button type="button" className="sl-way sl-new" aria-expanded={writing} onClick={()=>setWriting(!writing)}><i><WandSparkles size={42} aria-hidden="true" /></i><span><b>Generate a Presentation</b><small>Describe the presentation or bring a document, then edit your slides.</small></span></button>
    {writing ? <section className="card pg-panel pg-stack">
      <label>Topic or notes<textarea className="input" rows={3} value={idea} onChange={e=>setIdea(e.target.value)} /></label>
      <div className="pg-row"><label className="btn">Import notes<input className="sr-only" type="file" accept=".txt,.md,.srt,.vtt" onChange={e=>{ const file=e.target.files?.[0]; if(file)void task.run(async()=>setIdea(await readDocument(file))); e.target.value=''; }}/></label>
      <Button disabled={!idea.trim()||task.busy||!app.bound('script')} onClick={()=>void write()}>Draft slides</Button></div>
      <DataNote stage="script"/><SetupNotice stage="script" purpose="Automatic drafting"/>
      <label>Slide text<textarea className="input" rows={8} placeholder="Start each slide with a heading. A blank line starts the next slide." value={draft} onChange={e=>setDraft(e.target.value)}/></label>
      <Button variant="primary" disabled={!draft.trim()||task.busy} onClick={()=>void make()}>Open {parseScript(draft).length} slides in Studio</Button>
    </section>:null}
    {task.busy?<div className="pg-row" role="status">{status}<Button onClick={task.cancel}>Cancel</Button></div>:null}
    {task.error?<Notice tone="danger">{task.error}</Notice>:null}
  </AppPage>;
}
