import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { Button } from '@openheygen/ui-theme';
import { useUrl } from '../../modules/common/files.tsx';
import { maximum } from './read.ts';
import { SlidePreview } from './preview.tsx';
import type { Card, Deck } from './outline.ts';

interface Props {
  deck: Deck;
  index: number;
  select: (index: number) => void;
  change: (deck: Deck, index: number) => void;
  picture: (file: File) => void;
  render: (mp4: boolean) => void;
  open: () => void;
  back: () => void;
  busy: boolean;
}

function Thumbnail({card}: {card: Card}) {
  const url = useUrl(card.picture);
  return url ? <img loading="lazy" alt="" src={url}/> : null;
}

export function Review({deck:{title,slides}, index, select, change, picture, render, open, back, busy}: Props) {
  const current = slides[index]!;
  const list = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[index,slides.length]);
  const update = (patch: Partial<Card>) => {
    const next = slides.slice();
    next[index] = {...current,...patch};
    change({title,slides:next},index);
  };
  const move = (to:number) => {
    const next = slides.slice();
    next.splice(index,1);
    next.splice(to,0,current);
    change({title,slides:next},to);
  };
  const add = (card: Card) => {
    const next = slides.slice();
    next.splice(index+1,0,card);
    change({title,slides:next},index+1);
  };
  const remove = () => {
    if (!confirm('Remove slide '+(index+1)+' from this presentation?')) return;
    change({title,slides:slides.filter((_,i)=>i!==index)},Math.min(slides.length-2,index));
  };
  const invalid = slides.findIndex(card=>!card.excluded && !card.heading.trim() && (card.body.trim() || (!card.picture && !card.script.trim())));
  const count = slides.filter(card => !card.excluded).length;
  const blocked = !count || invalid !== -1 || !title.trim();
  const warnings = slides.flatMap((card,i) => card.omissions?.length && !card.excluded ?
    [`Slide ${i+1} omits ${card.omissions.join(', ')}.`] : []);
  return <fieldset disabled={busy} className="sl-review">
    <div className="sl-actions">
      <Button onClick={back}>Back to source</Button>
      <input className="input" aria-label="Presentation title" value={title} placeholder="Presentation title" onChange={e=>change({title:e.target.value,slides},index)}/>
      <Button variant="primary" disabled={blocked} onClick={open}>
        Open {count} {count===1?'slide':'slides'} in Studio
      </Button>
    </div>
    {warnings.length > 0 && <details className="sl-warning" open>
      <summary>Some PowerPoint details were left out. Upload a PDF to keep the original layout.</summary>
      {warnings.map(warning => <p key={warning}>{warning}</p>)}
    </details>}
    {invalid!==-1 && <p role="alert">Add a heading to slide {invalid+1}.</p>}
    {!count && <p role="alert">Include at least one slide in the video.</p>}
    {!title.trim() && <p role="alert">Add a presentation title.</p>}
    <div className="sl-work">
      <div className="sl-list" ref={list} role="group" aria-label="Slide order">
        {slides.map((card,i)=><button key={i} type="button" aria-current={index===i?'step':undefined}
          aria-label={'Review slide '+(i+1)} onClick={()=>select(i)}>
          <b>{i+1}</b><Thumbnail card={card}/><span>{card.excluded?'Skipped · ':''}{card.heading||card.script||(card.page?'PDF page':'Untitled slide')}</span>
        </button>)}
      </div>
      <section className="card sl-panel">
        <div className="sl-controls">
          <strong aria-live="polite">Slide {index+1} of {slides.length}</strong>
          <Button aria-label="Move slide earlier" title="Move earlier" disabled={index===0} onClick={()=>move(index-1)}><ArrowUp size={16}/></Button>
          <Button aria-label="Move slide later" title="Move later" disabled={index===slides.length-1} onClick={()=>move(index+1)}><ArrowDown size={16}/></Button>
          <Button aria-label="Duplicate slide" title="Duplicate" disabled={slides.length>=maximum} onClick={()=>add({...current})}><Copy size={16}/></Button>
          <Button aria-label="Remove slide" title="Remove" disabled={slides.length===1} onClick={remove}><Trash2 size={16}/></Button>
          <Button disabled={slides.length>=maximum} onClick={()=>add({heading:'',body:'',script:''})}><Plus size={16}/>Add slide</Button>
        </div>
        <div className="sl-fields">
          <div>
            <SlidePreview card={current}/>
            <p className="small muted">Preview halfway through this slide. {current.page ? 'The PDF artwork stays fixed. You can edit its narration.' : 'Check that the text fits before exporting.'}</p>
            <div className="sl-resume">
              <input ref={upload} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Slide picture" onChange={e=>{
                const file=e.target.files?.[0]; e.target.value='';
                if (file) picture(file);
              }}/>
              <Button onClick={()=>upload.current?.click()}>{current.picture?'Replace picture':'Add picture'}</Button>
              {current.picture && <Button onClick={()=>update({picture:undefined,page:false,pictureLeft:false})}>Remove picture</Button>}
            </div>
            {current.picture && !current.page && current.heading.trim() &&
              <label>Picture position<select className="input" value={current.pictureLeft?'left':'right'} onChange={e=>update({pictureLeft:e.target.value==='left'})}>
                <option value="right">Right of text</option><option value="left">Left of text</option>
              </select></label>}
          </div>
          <div className="sl-edit">
            {!current.page && <>
              <label>Heading<input className="input" maxLength={100} value={current.heading} onChange={e=>update({heading:e.target.value})}/></label>
              <label>On-screen text<textarea className="input" rows={4} value={current.body} onChange={e=>update({body:e.target.value})}/></label>
            </>}
            <label>Narration<textarea className="input" rows={5} value={current.script} onChange={e=>update({script:e.target.value})}/></label>
            <label>Slide length<select className="input" value={current.seconds ?? ''} onChange={e=>update({seconds:Number(e.target.value)||undefined})}>
              <option value="">Fit the narration</option>{[2,4,6,8,10,15,20,30,45,60].map(sec=><option value={sec} key={sec}>{sec} seconds</option>)}
            </select></label>
            <label className="sl-include"><input type="checkbox" checked={!current.excluded} onChange={e=>update({excluded:!e.target.checked})}/>Include this slide in the video</label>
          </div>
        </div>
      </section>
    </div>
    <div className="sl-resume">
      <p>Export a silent video with the narration shown as captions. To add a voice, open the slides in Studio.</p>
      <Button disabled={blocked} onClick={()=>render(false)}>Export WebM</Button>
      <Button disabled={blocked} onClick={()=>render(true)}>Export MP4</Button>
    </div>
  </fieldset>;
}
