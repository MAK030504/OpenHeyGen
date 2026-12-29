import { memo, useEffect, useRef, useState } from 'react';
import type { RevealApi } from 'reveal.js';
import { ChevronLeft, ChevronRight, Maximize, Minimize, X } from 'lucide-react';
import type { BrandKit } from '@openheygen/contracts';
import { FRAME_FONT_FAMILY } from '@openheygen/studio-core';
import { Button } from '@openheygen/ui-theme';
import { useUrl } from '../../modules/common/files.tsx';
import { dataUrl } from '../../modules/common/html.ts';
import { download, fileName } from '../common/format.ts';
import { fitPicture, fitSlideText, frame, slideLayout, type Box } from './layout.ts';
import { studioSlide, type Card, type Deck } from './outline.ts';
import type { Slide } from './read.ts';

export type SlideOutput = 'studio' | 'project' | 'powerpoint';

function position({x,y,w,h}: Box) {
  return { left: x*100+'%', top: y*100+'%', width: w*100+'%', height: h*100+'%' };
}

export const SlideFace = memo(function SlideFace({card,kit}: {card:Card; kit?:BrandKit}) {
  const photo = useUrl(card.picture);
  const layout = slideLayout(studioSlide(card),kit);
  return <div className="sl-preview" style={{background:layout.background}} aria-label="Slide preview">
    {layout.accent && <i style={{...position(layout.accent), background:layout.accent.color}}/>}
    {layout.text.map(layer=>{
      if (!layer.text) return null;
      const face = kit?.fonts?.[layer.font]?.name;
      return <span key={layer.font} dir="auto" style={{
        ...position(layer), color:layer.color, textAlign:layer.align, fontFamily:face || FRAME_FONT_FAMILY,
        fontWeight:layer.weight, fontSize:fitSlideText(layer,face)*100/frame.width+'cqw',
      }}>{layer.text}</span>;
    })}
    {photo && <img style={position(layout.picture)} alt="Imported slide" src={photo} loading="lazy"/>}
  </div>;
});

// LAYOUT_WIDE uses inches for geometry and points for fonts.
const height = 7.5, width = height * frame.width / frame.height;
const inches = ({x,y,w,h}:Box) => ({x:x*width, y:y*height, w:w*width, h:h*height});
const hex = (color:string) => color.replace(/^#/,'');

export async function downloadPowerPoint(title:string, slides:Slide[], kit:BrandKit|undefined,
  signal:AbortSignal, progress:(message:string)=>void) {
  if (!slides.length) throw Error('Choose at least one slide.');
  const {default: PowerPoint} = await import('pptxgenjs').catch(()=>{
    throw Error('PowerPoint export could not load. Save a review, reload the page and try again.');
  });
  const presentation = new PowerPoint();
  presentation.layout = 'LAYOUT_WIDE';
  presentation.title = title;
  presentation.author = presentation.company = 'OpenHeyGen';
  presentation.subject = title;
  const pictures = new Map<Blob,{data:string; width:number; height:number}>();
  for (const [index,slide] of slides.entries()) {
    signal.throwIfAborted();
    progress(`Preparing slide ${index+1} of ${slides.length}…`);
    const page = presentation.addSlide();
    const layout = slideLayout(slide,kit);
    page.background = {color:hex(layout.background)};
    if (layout.accent) page.addShape(presentation.ShapeType.rect,{
      ...inches(layout.accent), fill:{color:hex(layout.accent.color)}, line:{type:'none'}, objectName:'Accent',
    });
    for (const layer of layout.text) {
      if (!layer.text) continue;
      const face = kit?.fonts?.[layer.font]?.name;
      // The PowerPoint writer interpolates font names into XML attributes.
      const fontFace = face && face!=='system-ui' && /^[\p{L}\p{N} ._-]+$/u.test(face) ? face : 'Arial';
      page.addText(layer.text,{
        ...inches(layer), align:layer.align, valign:'top', color:hex(layer.color), bold:layer.weight===800,
        fontFace, fontSize:fitSlideText(layer,fontFace)*height*72/frame.height, margin:0, paraSpaceAfter:0,
        fit:'shrink', wrap:true, objectName:layer.name,
      });
    }
    if (slide.picture) {
      let picture = pictures.get(slide.picture);
      if (!picture) {
        const bitmap = await createImageBitmap(slide.picture).catch(()=>{
          throw Error(`Could not open the picture on slide ${index+1}. Replace it and try again.`);
        });
        const {width,height} = bitmap;
        bitmap.close();
        signal.throwIfAborted();
        picture = {width,height,data:await dataUrl(slide.picture)};
        pictures.set(slide.picture,picture);
      }
      page.addImage({data:picture.data, ...inches(fitPicture(layout.picture,picture.width,picture.height)),
        objectName:slide.page?'PDF artwork':'Picture'});
    }
    if (slide.script) page.addNotes(slide.script);
  }
  signal.throwIfAborted();
  progress('Creating the PowerPoint file…');
  const result = await presentation.write({outputType:'blob'}).catch(()=>{
    throw Error('Could not create the PowerPoint file. Select fewer slides and try again.');
  });
  signal.throwIfAborted();
  if (!(result instanceof Blob) || !result.size) throw Error('Could not save the PowerPoint file. Try fewer slides.');
  const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  download(result.slice(0,result.size,mime),fileName(title,'pptx'));
}

export function Presenter({deck,kit,close}: {deck:Deck;kit?:BrandKit;close:(index:number)=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<RevealApi | null>(null);
  const [at,show] = useState(0);
  const [notes,toggleNotes] = useState(false);
  const [ready,setReady] = useState(false);
  const [full,setFull] = useState(false);
  const [error,fail] = useState('');
  const cards = deck.slides.flatMap((card,index)=>card.excluded?[]:[{card,index}]);
  const active = cards[at]!;
  useEffect(()=>{
    const modal = dialog.current!, element = host.current!;
    modal.showModal();
    let disposed = false;
    let observer: ResizeObserver | undefined;
    const changed = () => show(player.current?.getIndices().h ?? 0);
    const fullscreen = () => setFull(document.fullscreenElement===stage.current);
    document.addEventListener('fullscreenchange',fullscreen);
    async function start() {
      const [{default: Reveal}] = await Promise.all([import('reveal.js'),import('reveal.js/reveal.css')]);
      if (disposed) return;
      const api = new Reveal(element,{
        ...frame, embedded:true, margin:0, minScale:0.04, maxScale:6, center:false,
        controls:false, progress:false, overview:false, keyboard:false, touch:true, help:false,
        hash:false, history:false, respondToHashChanges:false, postMessage:false, postMessageEvents:false,
        focusBodyOnPageVisibilityChange:false, scrollActivationWidth:0,
        transition:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'none':'fade',
        transitionSpeed:'fast',
      });
      player.current = api;
      await api.initialize();
      if (disposed) return;
      api.on('slidechanged',changed);
      observer = new ResizeObserver(()=>api.layout());
      observer.observe(element);
      setReady(true);
    }
    void start().catch(()=>{ if (!disposed) fail('The presentation could not open. Close it and try again.'); });
    return ()=>{
      disposed = true;
      observer?.disconnect();
      document.removeEventListener('fullscreenchange',fullscreen);
      player.current?.off('slidechanged',changed);
      player.current?.destroy();
      player.current = null;
      modal.close();
    };
  },[]);
  const toggleFull = async () => {
    try {
      if (full) await document.exitFullscreen();
      else await stage.current!.requestFullscreen();
    } catch { fail('Full screen is unavailable. You can keep presenting in this window.'); }
  };
  const finish = () => close(active.index);
  return <dialog className="sl-presentation" ref={dialog} aria-label={deck.title}
    onCancel={e=>{e.preventDefault();finish();}}
    onKeyDown={e=>{
      if (!ready || e.altKey || e.metaKey || e.ctrlKey) return;
      const api = player.current!;
      switch (e.key) {
        case 'ArrowLeft': case 'PageUp': api.prev(); break;
        case 'ArrowRight': case 'PageDown': api.next(); break;
        case 'Home': api.slide(0); break;
        case 'End': api.slide(cards.length-1); break;
        case ' ': if (e.target instanceof HTMLButtonElement) return; api.next(); break;
        default: return;
      }
      e.preventDefault();
    }}>
    <div className="sl-stage" ref={stage}>
      <div className="reveal" ref={host} tabIndex={0} aria-label="Use the left and right arrows to change slides">
        <div className="slides">
          {cards.map(({card,index})=><section key={index}><SlideFace card={card} kit={kit}/></section>)}
        </div>
      </div>
      {!ready && !error && <div role="status">Opening slides…</div>}
      {error && <div role="alert">{error}</div>}
      {notes && <div className="sl-note" key={at} tabIndex={0}>{active.card.script || 'No speaker notes for this slide.'}</div>}
      <div className="sl-controls">
        <Button aria-label="Previous slide" disabled={!ready || at===0} onClick={()=>player.current?.prev()}><ChevronLeft size={18}/></Button>
        <span aria-live="polite">{at+1} / {cards.length}</span>
        <Button aria-label="Next slide" disabled={!ready || at===cards.length-1} onClick={()=>player.current?.next()}><ChevronRight size={18}/></Button>
        <Button aria-pressed={notes} onClick={()=>toggleNotes(!notes)}>{notes?'Hide notes':'Show notes'}</Button>
        {document.fullscreenEnabled && <Button aria-label={full?'Exit full screen':'Full screen'} onClick={()=>void toggleFull()}>
          {full?<Minimize size={18}/>:<Maximize size={18}/>}
        </Button>}
        <Button onClick={finish}><X size={18}/>End show</Button>
      </div>
    </div>
  </dialog>;
}
