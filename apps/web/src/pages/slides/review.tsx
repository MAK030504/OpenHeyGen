import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { Button } from '@openheygen/ui-theme';
import { useUrl } from '../../modules/common/files.tsx';
import { maximum } from './read.ts';
import type { Card, Deck } from './outline.ts';

interface Props {
  deck: Deck;
  change: (deck: Deck)=>void;
  open: ()=>void;
  back: ()=>void;
  busy: boolean;
}

export function Review({deck:{title,slides}, change, open, back, busy}: Props) {
  const [index, select] = useState(0);
  const current = slides[index]!;
  const photo = useUrl(current.picture);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[index,slides.length]);
  const update = (patch: Partial<Card>) => {
    const next = slides.slice();
    next[index] = {...current,...patch};
    change({title,slides:next});
  };
  const move = (to:number) => {
    const next = slides.slice();
    next.splice(index,1);
    next.splice(to,0,current);
    select(to);
    change({title,slides:next});
  };
  const add = (card: Card) => {
    const next = slides.slice();
    next.splice(index+1,0,card);
    select(index+1);
    change({title,slides:next});
  };
  const remove = () => {
    if (!confirm('Remove slide '+(index+1)+' from this presentation?')) return;
    select(Math.min(slides.length-2,index));
    change({title,slides:slides.filter((_,i)=>i!==index)});
  };
  const invalid = slides.findIndex(card=>!card.heading.trim() && (card.body.trim() || (!card.picture && !card.script.trim())));
  return <fieldset disabled={busy} className="sl-review">
    <div className="sl-actions">
      <Button onClick={back}>Back to source</Button>
      <input className="input" aria-label="Presentation title" value={title} placeholder="Presentation title" onChange={e=>change({title:e.target.value,slides})}/>
      <Button variant="primary" disabled={invalid!==-1||!title.trim()} onClick={open}>
        Open {slides.length} {slides.length===1?'slide':'slides'} in Studio
      </Button>
    </div>
    {invalid!==-1 && <p role="alert">Add a heading to slide {invalid+1}.</p>}
    <div className="sl-work">
      <div className="sl-list" ref={list} role="group" aria-label="Slide order">
        {slides.map((card,i)=><button key={i} type="button" aria-current={index===i?'step':undefined}
          aria-label={'Review slide '+(i+1)} onClick={()=>select(i)}>
          <b>{i+1}</b><span>{card.heading||card.script||(card.page?'PDF page':'Untitled slide')}</span>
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
            <div className={'sl-preview'+(current.page?' sl-page':'')} aria-label="Slide preview">
              {!current.page && <div><i/><strong>{current.heading}</strong><span>{current.body}</span></div>}
              {photo && <img alt="Imported slide" src={photo}/>}
            </div>
            <p className="small muted">{current.page?'The PDF artwork stays fixed. You can edit its narration.':
              'Approximate preview. Check text size and placement on the Studio canvas.'}</p>
          </div>
          <div className="sl-edit">
            {!current.page && <>
              <label>Heading<input className="input" maxLength={100} value={current.heading} onChange={e=>update({heading:e.target.value})}/></label>
              <label>On-screen text<textarea className="input" rows={4} value={current.body} onChange={e=>update({body:e.target.value})}/></label>
            </>}
            <label>Narration<textarea className="input" rows={5} value={current.script} onChange={e=>update({script:e.target.value})}/></label>
          </div>
        </div>
      </section>
    </div>
  </fieldset>;
}
