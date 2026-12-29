import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Download, Plus, Presentation, Trash2 } from 'lucide-react';
import { Button } from '@openheygen/ui-theme';
import { Presenter, type SlideOutput } from './adapter.tsx';
import { useUrl } from '../../modules/common/files.tsx';
import { useApp, useCollection } from '../../services.tsx';
import { newKit } from '../brand/kits.ts';
import { readable } from '../brand/styles.ts';
import { hasConsent } from '@openheygen/studio-core';
import { DataNote, SetupNotice } from '../common/sources.tsx';
import { useTask } from '../common/use-task.ts';
import { maximum } from './read.ts';
import type { Card, Deck } from './outline.ts';

import type { BrandKit } from '@openheygen/contracts';
import { SlidePreview } from './preview.tsx';
import { PresentationOptions } from './settings.tsx';
import { SlideRecording } from './recording.tsx';

function Thumbnail({card, current}: {card:Card; current:boolean}) {
  const url = useUrl(card.picture);
  return url ? <img loading="lazy" alt={current?'Imported slide':''} src={url}/> : null;
}

interface Props {
  render: (mp4:boolean,kit?:BrandKit)=>void;
  deck: Deck;
  change: (deck: Deck, index?:number)=>void;
  open: (target:SlideOutput)=>void;
  index:number;
  select:(index:number)=>void;
  picture:(file:File)=>void;
  narrate:(text:string)=>void;
  leave:(href:string)=>void;
  back: ()=>void;
  artwork: (file:File)=>void;
  busy: boolean;
}

const fonts = ['Arial','Georgia','Verdana','Courier New','Times New Roman','Trebuchet MS','Helvetica','system-ui'];

export function Review({render, deck, change, open, back, busy, artwork, picture, narrate, leave, index, select}: Props) {
  const {title,slides,theme} = deck;
  const app = useApp();
  const {store} = app;
  const avatars = useCollection('avatars');
  const avatar = avatars?.find(a=>a.id===deck.avatarId && hasConsent(a));
  const voice = deck.voice === undefined ? avatar?.voice : deck.voice;
  const assets = useCollection('assets');
  const recordings = assets?.filter(asset => asset.kind === 'audio' && hasConsent(asset)) ?? [];
  const recorded = slides.some(card => !card.excluded && card.audioAssetId);
  const missing = slides.findIndex(card => !card.excluded && card.audioAssetId && !recordings.some(a => a.id === card.audioAssetId));
  const kits = useCollection('brandKits');
  const kit = kits?.find(k=>k.id===deck.brandKitId);
  const task = useTask();
  const font = deck.font ?? theme?.fonts.find(f=>fonts.includes(f)) ?? 'system-ui';
  const save = ()=>task.run(async ()=>{
    if (!theme) return;
    const colors = theme.colors.length ? [...theme.colors] : ['#eff5ff'];
    if (colors.length===1) colors.push(readable(colors[0]!));
    const kit = newKit(title.trim().slice(0,80),colors);
    kit.fonts = {Title:{id:crypto.randomUUID(),name:font},Body:{id:crypto.randomUUID(),name:font}};
    await store.brandKits.put(kit);
    change({...deck,brandKitId:kit.id});
  });
  const current = slides[index]!;
  const [presenting,present] = useState(false);
  const narrationSource = [current.heading, current.body].join('\n').trim() || current.notes?.trim() || current.script.trim();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[index,slides.length]);
  const update = (patch: Partial<Card>) => {
    const next = slides.slice();
    next[index] = {...current,...patch};
    change({...deck,slides:next});
  };
  const move = (to:number) => {
    const next = slides.slice();
    next.splice(index,1);
    next.splice(to,0,current);
    change({...deck,slides:next},to);
  };
  const add = (card: Card) => {
    const next = slides.slice();
    next.splice(index+1,0,card);
    change({...deck,slides:next},index+1);
  };
  const remove = () => {
    if (!confirm('Remove slide '+(index+1)+' from this presentation?')) return;
    change({...deck,slides:slides.filter((_,i)=>i!==index)},Math.min(slides.length-2,index));
  };
  const selected = slides.filter(s=>!s.excluded).length;
  const invalid = slides.findIndex(card=>!card.excluded && !card.page && !card.heading.trim() && (card.body.trim() || !card.picture));
  const oversized = slides.findIndex(card=>!card.excluded && ((!card.page && card.body.length>20_000) || card.script.length>200_000));
  const slidesBlocked = !selected || invalid !== -1 || !title.trim() || (!!deck.brandKitId && !kit);
  const blocked = slidesBlocked || missing !== -1 || oversized !== -1 || (!!deck.avatarId && !avatar);
  const warnings = slides.flatMap((card,i)=>card.omissions?.length && !card.excluded ? [`Slide ${i+1} · ${card.omissions.join(', ')}`]:[]);
  return <fieldset disabled={busy||task.busy} className="sl-review" onClick={event=>{
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="#/"]');
    if (!link) return;
    event.preventDefault();
    if (!busy && !task.busy) leave(link.hash);
  }}>
    <div className="sl-actions">
      <Button onClick={back}>Back to source</Button>
      <input className="input" maxLength={160} aria-label="Presentation title" value={title} placeholder="Presentation title" onChange={e=>change({...deck,title:e.target.value})}/>
      <Button variant="primary" disabled={blocked} onClick={()=>open('studio')}>
        Open {selected} {selected===1?'slide':'slides'} in Studio
      </Button>
    </div>
    <div className="sl-controls">
      <Button disabled={slidesBlocked} onClick={()=>present(true)}><Presentation size={16}/>Present</Button>
      <Button disabled={slidesBlocked} onClick={()=>open('powerpoint')}><Download size={16}/>Download PowerPoint</Button>
      <Button disabled={blocked} onClick={()=>open('project')}>Download Studio file</Button>
    </div>
    <small>Only selected slides are shown or exported. PowerPoint saves narration as speaker notes. Opening Studio saves your full review in this browser.</small>
    {presenting && <Presenter deck={deck} kit={kit} close={at=>{present(false);select(at);}}/>}
    <PresentationOptions deck={deck} change={change} avatar={avatar} kits={kits}/>
    {deck.avatarId && avatars && !avatar && <p role="alert">This presenter is missing or needs permission. Choose another or remove the presenter.</p>}
    {deck.brandKitId && kits && !kit && <p role="alert">This brand is no longer available.
      <Button onClick={()=>change({...deck,brandKitId:undefined})}>Remove missing brand</Button></p>}
    {deck.sourceCount && slides.some(s=>s.sourceIndex!==undefined && !s.page) && <div className="sl-artwork">
      <p>Editable slides reflow text and keep one picture per slide. For exact artwork, attach the same deck as a PDF. Your narration stays editable.</p>
      {warnings.length>0 && <details open><summary>Omissions in {warnings.length} selected {warnings.length===1?'slide':'slides'}</summary>
        <ul>{warnings.map(msg=><li key={msg}>{msg}</li>)}</ul>
      </details>}
      <div className="sl-controls">
        <label className="btn pg-file">Use PDF artwork<input className="sr-only" type="file" accept=".pdf" onChange={e=>{
          const file = e.target.files?.[0]; e.target.value=''; if (file) artwork(file);
        }}/></label>
        {theme && !kit && <>
          <span>Detected {theme.colors.length} colors {theme.fonts.length>0 && '· '+theme.fonts.join(', ')}</span>
          {theme.colors.map(c=><i key={c} title={c} style={{background:c}}/>)}
          <label>Use one font <select value={font} onChange={e=>change({...deck,font:e.target.value})}>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
          <Button disabled={!title.trim()} onClick={()=>void save()}>Save and apply brand</Button>
        </>}
        {kit && <Button onClick={()=>change({...deck,brandKitId:undefined})}>Detach {kit.name} brand</Button>}
      </div>
      <small>Original fonts are replaced with Studio fonts unless you apply a brand.</small>
      {task.error && <p role="alert">{task.error}</p>}
    </div>}
    {!selected && <p role="alert">Include at least one slide in the video.</p>}
    {!title.trim() && <p role="alert">Add a presentation title.</p>}
    {invalid!==-1 && <p role="alert">Add a heading to slide {invalid+1}.</p>}
    {assets && missing!==-1 && <p role="alert">The recording on slide {missing+1} is missing or needs permission. Remove it or choose another recording.</p>}
    {oversized!==-1 && <p role="alert">Split slide {oversized+1} into shorter slides. Studio accepts up to 20,000 characters on screen and 200,000 in the narration.</p>}
    <div className="sl-controls">
      <label><input type="checkbox" checked={selected===slides.length} onChange={e=>change({...deck,slides:slides.map(s=>({...s,excluded:!e.target.checked}))})}/> All slides</label>
      <small role="status">{selected} of {slides.length} selected</small>
    </div>
    <div className="sl-work">
      <div className="sl-list" ref={list} role="group" aria-label="Slide order">
        {slides.map((card,i)=><div key={i}><input type="checkbox" aria-label={'Include slide '+(i+1)} checked={!card.excluded}
          onChange={e=>change({...deck,slides:slides.map((s,j)=>i===j?{...s,excluded:!e.target.checked}:s)})}/>
          <button type="button" aria-current={index===i?'step':undefined}
          aria-label={'Review slide '+(i+1)} onClick={()=>select(i)}>
          <b>{i+1}</b><Thumbnail card={card} current={i===index}/><span>{card.heading||card.script||(card.page?'PDF page':'Untitled slide')}</span>
        </button></div>)}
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
            <SlidePreview card={current} kit={kit} avatar={avatar} settings={deck}/>
            {current.page && <p className="small muted">The PDF artwork stays fixed. You can edit its narration.</p>}
            {current.page && current.editable && <Button onClick={()=>update({
              ...current.editable, page:false, editable:undefined,
            })}>Restore editable slide</Button>}
            {voice && !current.audioAssetId && <p className="small muted">Generate the voice in Studio. Spoken slides follow the recording length. Slides with no narration stay silent.</p>}
            {deck.avatarId && !voice && !current.audioAssetId && <p className="small muted">The presenter will stay still. Choose a voice or add a recording for spoken narration.</p>}
            <SlideRecording key={index} id={current.audioAssetId} script={current.script} recordings={recordings}
              change={audioAssetId => update({audioAssetId})}/>
          </div>
          <div className="sl-edit">
            {!current.page && <>
              <label>Layout<select className="input" value={current.layout??'left'} onChange={e=>update({layout:e.target.value as Card['layout'],pictureLeft:undefined})}>
                <option value="left">Text on the left</option><option value="center">Centered text</option><option value="right">Text on the right</option>
              </select></label>
              <label>Heading<input className="input" maxLength={100} value={current.heading} onChange={e=>update({heading:e.target.value})}/></label>
              <label>On-screen text<textarea className="input" rows={4} value={current.body} onChange={e=>update({body:e.target.value})}/></label>
            </>}
            <div className="sl-controls">
              <label className="btn pg-file">{current.picture?'Replace picture':'Add picture'}
                <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e=>{
                  const file=e.target.files?.[0]; e.target.value=''; if (file) picture(file);
                }}/>
              </label>
              {current.picture && <Button onClick={()=>update({picture:undefined,page:false,editable:undefined})}>Remove picture</Button>}
            </div>
            {current.picture && !current.page && current.heading.trim() &&
              <label>Picture position<select className="input" value={(current.pictureLeft ?? (current.layout==='right'))?'left':'right'} onChange={e=>update({pictureLeft:e.target.value==='left'})}>
                <option value="right">Right of text</option><option value="left">Left of text</option>
              </select></label>}
            <label>Narration<textarea className="input" rows={5} value={current.script} onChange={e=>update({script:e.target.value})}/></label>
            {current.notes!==undefined && <div className="sl-controls">
              <Button disabled={current.notes===current.script} onClick={()=>update({script:current.notes})}>Restore narration</Button>
              {current.heading && <Button onClick={()=>update({script:[current.heading,current.body].filter(Boolean).join('\n')})}>Use slide text</Button>}
            </div>}
            {narrationSource && <details className="sl-writer">
              <summary>Write narration for this slide</summary>
              <p>Draft a short script from the slide text. Undo restores your previous narration.</p>
              {app.bound('script')?.adapter.manifest.id==='browser-writer' && <p>Local drafts are in English.</p>}
              <DataNote stage="script"/><SetupNotice stage="script" purpose="Drafting narration"/>
              {app.bound('script') && <Button onClick={()=>narrate(narrationSource)}>Draft narration</Button>}
            </details>}
            {!current.audioAssetId && (!voice || !current.script.trim()) && <label>Slide length<select className="input" value={current.seconds ?? ''} onChange={e=>update({seconds:Number(e.target.value)||undefined})}>
              <option value="">Fit the narration</option>{[2,4,6,8,10,15,20,30,45,60].map(sec=><option value={sec} key={sec}>{sec} seconds</option>)}
            </select></label>}
            <label className="sl-include"><input type="checkbox" checked={!current.excluded} onChange={e=>update({excluded:!e.target.checked})}/>Include this slide in the video</label>
          </div>
        </div>
      </section>
    </div>
    {recorded && <p>Open Studio to export with your recordings. Each recording replaces the selected voice on its slide.</p>}
    {!deck.avatarId && !voice && !recorded && <div className="sl-resume">
      <p>Export a silent video {deck.captionStyle==='off'?'without captions':'with the narration shown as captions'}. For spoken narration, choose a voice and open Studio.</p>
      <Button disabled={blocked} onClick={()=>render(false,kit)}>Export WebM</Button>
      <Button disabled={blocked} onClick={()=>render(true,kit)}>Export MP4</Button>
    </div>}
  </fieldset>;
}
