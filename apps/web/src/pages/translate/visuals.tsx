import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { Output, type Media } from '../../modules/common/files.tsx';
import { convert } from '../../modules/common/convert.ts';
import { download, fileName } from '../common/format.ts';
import { progressText, useTask } from '../common/use-task.ts';
import { canTranslateHere, localMessage, translateText } from './text.ts';
import { bounded, invalidRegion, overlayPlayer, paintRegions, type PaintText, type Region } from './regions.ts';

interface Props {
  media:Media;
  video:RefObject<HTMLVideoElement|null>;
  from:string;
  target:string;
  regions:Region[];
  paint?:PaintText;
  onEdit:(regions:Region[])=>void;
  disabled:boolean;
  onBusy:(busy:boolean)=>void;
}
const fields = {left:'Left',top:'Top',width:'Width',height:'Height',from:'Start (s)',until:'End (s)'} as const;

export function Visuals({media,video,from,target,regions,paint,onEdit,disabled,onBusy}:Props) {
  const app=useApp(), task=useTask();
  const source=app.bound('translate');
  const [opened,open]=useState(!!regions.length);
  const [selected,pick]=useState(0);
  const [at,seek]=useState(0);
  const [error,fail]=useState('');
  const [original,compare]=useState(false);
  const [exported,save]=useState<{blob:Blob;edits:Region[]}>();
  const surface=useRef<HTMLCanvasElement>(null);
  const drag=useRef<{x:number;y:number}>(null);
  const [outline,mark]=useState<Region>();
  const index=Math.min(selected,regions.length-1), current=regions[index];
  const busy=task.busy||disabled;
  const local=canTranslateHere(from,[target]);
  const wrong=regions.some(invalidRegion)||!!error;
  const add=(r:Region)=>{ pick(regions.length); onEdit([...regions,bounded(r,media)]); };
  const change=(part:Partial<Region>)=>current && onEdit(regions.with(index,bounded({...current,...part},media)));
  const make=(left:number,top:number,width:number,height:number):Region=>({
    left,top,width,height,from:0,until:media.seconds,ink:'#ffffff',fill:'#191d32',text:'',source:'',
  });
  const point=(e:PointerEvent<HTMLCanvasElement>)=>{
    const b=e.currentTarget.getBoundingClientRect();
    return {x:(e.clientX-b.left)*media.width/b.width,y:(e.clientY-b.top)*media.height/b.height};
  };
  const selection=(e:PointerEvent<HTMLCanvasElement>)=>{
    const a=drag.current!, b=point(e);
    return bounded(make(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y)),media);
  };
  useEffect(()=>{onBusy(task.busy);return ()=>onBusy(false);},[onBusy,task.busy]);
  useEffect(()=>{
    const player=video.current, canvas=surface.current;
    if (!opened||!player||!canvas) return;
    const g=canvas.getContext('2d')!;
    const draw=()=>{
      if (player.readyState<2) return;
      seek(player.currentTime);
      g.drawImage(player,0,0,media.width,media.height);
      try {
        if (!original) {
          if (regions.some(invalidRegion)) paintRegions(regions.filter(r=>!invalidRegion(r)))(g,player.currentTime);
          else paint?.(g,player.currentTime);
        }
        fail('');
      } catch(err) { fail(err instanceof Error ? err.message : 'Shorten the text or enlarge the selected area.'); }
    };
    draw();
    const events=['seeked','loadeddata','timeupdate','pause'];
    events.forEach(event=>player.addEventListener(event,draw));
    return ()=>events.forEach(event=>player.removeEventListener(event,draw));
  },[opened,media,video,paint,original,regions]);

  const translate=()=>task.run(async ctx=>{
    if (!current || !target || !current.source.trim()) return;
    if (local && !confirm(localMessage)) return;
    if (!local && source?.adapter.manifest.location==='remote' &&
        !confirm(`Send the selected text to ${source.adapter.manifest.name} for translation? Your video stays here. The exact charge is unknown.`)) return;
    const [text]=await translateText([current.source],from,target,local?null:source,ctx);
    ctx.signal.throwIfAborted();
    change({text:text!});
  });
  const render=(portable:boolean)=>task.run(async ({signal,onProgress})=>{
    const tick=(n:number)=>onProgress({phase:'running',note:`Saving ${Math.round(n*100)}%`});
    if(portable) {
      const archive=await overlayPlayer(media,regions,signal,tick);
      signal.throwIfAborted();
      download(archive,fileName(media.name+'-translated-player','zip'));
    } else {
      const blob=await convert(media,{width:media.width,height:media.height,paint},signal,tick);
      signal.throwIfAborted();
      save({blob,edits:regions});
    }
  });
  const box=outline||current;
  return <details className="tr-visuals" open={opened} onToggle={e=>open(e.currentTarget.open)}>
    <summary>Replace text in the picture{regions.length ? ' · '+regions.length : ''}</summary>
    {opened && <>
      <p>Draw over a title or sign, then enter its translation. Only the marked area changes during the time you choose.
        {' '}{target ? `Editing the ${target} version.` : 'Editing the original language version. Choose one target above to edit another version.'}</p>
      <div className="tr-crop">
        <canvas aria-label="Text replacement preview" ref={surface} width={media.width} height={media.height}
          onPointerDown={e=>{
            if (busy||!e.isPrimary||e.button!==0 || regions.length>=30) return;
            video.current?.pause();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current=point(e);
          }}
          onPointerMove={e=>{if(drag.current && e.isPrimary) mark(selection(e));}}
          onPointerUp={e=>{
            if (!drag.current||!e.isPrimary) return;
            const r=selection(e);
            if(!busy && r.width>=10 && r.height>=10) add(r);
            drag.current=null;mark(undefined);
          }}
          onPointerCancel={()=>{drag.current=null;mark(undefined);}} />
        {box && !original && <span style={{left:box.left/media.width*100+'%',top:box.top/media.height*100+'%',
          width:box.width/media.width*100+'%',height:box.height/media.height*100+'%'}}/>}
      </div>
      <div className="pg-row">
        <input aria-label="Review at time" style={{flex:1}} type="range" value={at} min={0} max={media.seconds} step=".001"
          onChange={e=>{if(video.current){video.current.pause();seek(e.target.valueAsNumber);video.current.currentTime=e.target.valueAsNumber;}}} />
        <small>{at.toFixed(3)} s</small>
        <label className="pg-check"><input type="checkbox" checked={original} onChange={e=>compare(e.target.checked)} />Show original</label>
      </div>
      <div className="pg-row">
        <Button disabled={busy || regions.length>=30} onClick={()=>add(make(media.width*.1,media.height*.1,media.width*.8,media.height*.15))}>Add text box</Button>
        {regions.map((r,i)=><Button key={i} aria-pressed={index===i} disabled={busy} onClick={()=>{
          pick(i); if(video.current) video.current.currentTime=r.from;
        }}>Box {i+1}</Button>)}
      </div>
      {current && <>
        <fieldset disabled={busy}>
          <legend>Box {index+1}</legend>
          <div className="tr-region-fields">
            {(Object.keys(fields) as Array<keyof typeof fields>).map(k=>{
              const timed=k==='from'||k==='until';
              return <label key={k}>{fields[k]}<input className="input" type="number" step={timed?'.001':1} min={0}
                max={timed?media.seconds:k==='left'||k==='width'?media.width:media.height}
                value={Number(current[k].toFixed(3))} onChange={e=>change({[k]:Number(e.target.value)})} /></label>;
            })}
          </div>
          <div className="pg-row">
            <label className="field">Original words
              <input className="input" maxLength={480} value={current.source} onChange={e=>change({source:e.target.value})} />
            </label>
            {target && (local||source?.adapter.translate) ? <Button disabled={!current.source.trim()} onClick={()=>void translate()}>
              Translate to {target}{local?' · 120 MB first use':''}
            </Button> : <small>Type your own version or select one target language. English to Spanish runs here.
              {' '}<a href="#/settings?stage=translate">Set up other languages</a></small>}
          </div>
          <label className="field">Replacement text
            <textarea className="input" rows={2} maxLength={480} dir="auto" value={current.text} onChange={e=>change({text:e.target.value})} />
          </label>
          <div className="pg-row">
            <label>Text color <input type="color" value={current.ink} onChange={e=>change({ink:e.target.value})}/></label>
            <label>Box color <input type="color" value={current.fill} onChange={e=>change({fill:e.target.value})}/></label>
            <Button onClick={()=>onEdit(regions.filter((_,i)=>i!==index))}>Remove box</Button>
          </div>
        </fieldset>
        {wrong && <Notice tone="warn">{error||'Add replacement text to each box, check its times and make it at least 10 pixels wide and high.'}</Notice>}
        <p className="small muted">The ZIP keeps the original file intact. Extract it and open index.html to play with the translated titles.
          WebM includes the titles in a compressed video. Both keep the original soundtrack. Use the dubbing controls for a new voice.</p>
        <div className="pg-row">
          <Button disabled={busy||wrong} onClick={()=>void render(true)}>Download player ZIP</Button>
          <Button disabled={busy||wrong} onClick={()=>void render(false)}>Export titled WebM</Button>
        </div>
      </>}
      {task.busy && <div className="pg-row"><span role="status">{progressText(task.progress,'Preparing…')}</span>
        <Button onClick={task.cancel}>Cancel</Button></div>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      {exported?.edits===regions && <Output blob={exported.blob} title="Translated titles"/>}
    </>}
  </details>;
}
