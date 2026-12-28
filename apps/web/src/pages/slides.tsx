import { CloudUpload } from 'lucide-react';
import { AppPage } from '../modules/frame.tsx';
import { StubButton } from '../stubs/ui.tsx';
import { NewSlides } from './slides/new-slides.tsx';
import './slides/slides.css';

export default function Slides() {
  return <AppPage title="PPT/PDF to video">
    <StubButton stub="slides-file" className="sl-way"><i><CloudUpload size={42} strokeWidth={1.6} aria-hidden="true" /></i><span><b>Upload slides</b><small>Bring a PowerPoint or PDF file. Each slide becomes a scene.</small></span></StubButton>
    <NewSlides />
  </AppPage>;
}
