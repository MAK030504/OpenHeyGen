import type { Aspect } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { CloudUpload, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { AppPage } from '../modules/frame.tsx';
import { useApp, useCollection } from '../services.tsx';
import { StubButton } from '../stubs/ui.tsx';
import { openNew } from './common/projects.ts';
import { AspectPicker } from './common/ui.tsx';
import { useTask } from './common/use-task.ts';
import { slidesProject, spokenText } from './slides/build.ts';
import { readPptx, type Slide } from './slides/pptx.ts';
import './slides/slides.css';

const MAX_FILE = 100 * 1024 * 1024;

export default function Slides() {
  const { store } = useApp(); const avatars = useCollection('avatars'); const reading = useTask(); const saving = useTask();
  const [deck, setDeck] = useState<{ name: string; slides: Slide[] } | null>(null); const [avatarId, setAvatarId] = useState(''); const [aspect, setAspect] = useState<Aspect>('16:9');
  const usable = avatars?.filter(hasConsent) ?? []; const avatar = usable.find((a) => a.id === avatarId) ?? usable[0];
  const read = (file: File) => { setDeck(null); void reading.run(async () => {
    if (file.size > MAX_FILE) throw new Error('This file is over 100 MB. Make its pictures smaller, then try again.');
    const slides = await readPptx(new Uint8Array(await file.arrayBuffer()));
    if (!slides.length) throw new Error('This presentation has no slides to show. Hidden slides are left out.');
    setDeck({ name: file.name.replace(/\.pptx$/i, ''), slides });
  }); };
  const make = () => saving.run(async () => { await openNew(store, await slidesProject(store, deck!.slides, { title: deck!.name || 'Slides', aspect, avatarId: avatar?.id ?? null })); });
  return <AppPage title="PPT/PDF to video">
    <label className="sl-way sl-file"><i><CloudUpload size={42} strokeWidth={1.6} aria-hidden="true" /></i><span><b>Upload slides</b><small>Choose a PowerPoint (.pptx) file. Each slide becomes a scene. PDF files are not read yet.</small></span>
      <input type="file" className="sr-only" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) read(file); }} /></label>
    {reading.busy ? <p className="muted" role="status">Reading the slides</p> : null}
    {reading.error ? <Notice tone="danger">{reading.error}</Notice> : null}
    {deck ? <section className="sl-deck"><h2>{deck.slides.length} {deck.slides.length === 1 ? 'slide' : 'slides'} from {deck.name}</h2>
      <p className="small muted">The words, speaker notes and largest picture of each slide are used on a plain page. The original design is not copied. The avatar says the notes, or the slide text where there are none.</p>
      <ol>{deck.slides.map((s, i) => <li key={i}><b>{s.title || `Slide ${i + 1}`}</b><span>{spokenText(s) || 'No words. Write a script in the studio.'}</span></li>)}</ol>
      {usable.length ? <label>Avatar<select className="input" value={avatar?.id ?? ''} onChange={(e) => setAvatarId(e.target.value)}>{usable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        : <Notice tone="hint">You have no avatar yet. You can add one later in the studio, or <a href="#/avatars?new=1">create one now</a>.</Notice>}
      <AspectPicker value={aspect} onChange={setAspect} />
      {saving.error ? <Notice tone="danger">{saving.error}</Notice> : null}
      <Button variant="primary" disabled={saving.busy} onClick={() => void make()}>Create the video project</Button>
    </section> : null}
    <StubButton stub="slides-write" className="sl-way sl-new"><i><WandSparkles size={42} strokeWidth={1.6} aria-hidden="true" /></i><span><b>Write new slides</b><small>Start from an idea or a document and get slides that become a video.</small></span></StubButton>
  </AppPage>;
}
