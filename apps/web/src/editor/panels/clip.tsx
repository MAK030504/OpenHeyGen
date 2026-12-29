import type { ImageElement, VideoSettings } from '@openheygen/contracts';
import { layerTiming, sceneDuration, videoDefaults } from '@openheygen/studio-core';
import { Button, Segmented, Slider } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { useAssetUrl } from '../../services.tsx';
import { useEditor } from '../context.tsx';
import { percent } from '../controls.tsx';
import { LayerTiming } from '../layer-timing.tsx';

const rounded = (n:number) => Math.round(n * 100) / 100;
function Point({ name, value, min, max, set }:{ name:string; value:number; min:number; max:number; set:(n:number)=>void }) {
  const [draft,edit] = useState<string>();
  const commit = () => {
    const n = Number(draft);
    if (draft?.trim() && Number.isFinite(n)) set(Math.min(max,Math.max(min,n)));
    edit(undefined);
  };
  return <label className="field"><span>{name} (s)</span>
    <input className="input" type="number" step=".01" min={min} max={max}
      value={draft ?? rounded(value)} onChange={e=>edit(e.target.value)} onBlur={commit}
      onKeyDown={e=>{ if(e.key==='Enter') e.currentTarget.blur(); if(e.key==='Escape') edit(undefined); }} />
  </label>;
}

/** Source trim never rewrites the uploaded file. The layer timing below controls its position on the scene. */
export function ClipSettings({layer}:{layer:ImageElement}) {
  const { state, scene, live, sceneIndex } = useEditor();
  const url = useAssetUrl(layer.clipAssetId);
  const source = useRef<HTMLVideoElement>(null);
  const [duration,measure] = useState(0);
  const [error,fail] = useState('');
  const video = layer.video ?? videoDefaults(duration);
  const current = live.scenes[sceneIndex] ?? scene;
  const {from,to} = layerTiming(current,layer);
  const span = sceneDuration(current) * (to - from);
  const set = (patch:Partial<VideoSettings>, key?:string) => {
    if (!video) return;
    state.updateElement(scene.id, layer.id, {video:{ ...video, ...patch }}, key ? {key:key+':'+layer.id} : {});
  };
  const updateTime = (inSec:number,outSec:number,time:number) => {
    if (inSec !== video?.inSec || outSec !== video?.outSec) set({inSec,outSec});
    if(source.current) source.current.currentTime=time;
  };
  const position = (fit:VideoSettings['fit']) => {
    if (video) state.updateElement(scene.id,layer.id,{x:0,y:0,w:1,h:1,video:{...video,fit}});
  };
  useEffect(()=>{
    const el=source.current;
    if(el?.readyState && video) el.currentTime=video.inSec;
  },[url,video?.inSec]);
  const gap=video ? Math.min(.1,video.durationSec) : 0;
  return <section className="ed-form ed-clip-panel" aria-label="Video layer">
    <h3 className="ed-clip">{layer.name}</h3>
    {url && <video ref={source} src={url} aria-label="Source video" muted playsInline controls
      onLoadedMetadata={e=>{ measure(e.currentTarget.duration); if(video) e.currentTarget.currentTime=video.inSec; }}
      onError={()=>fail('Cannot open this clip. Replace it with an MP4 or WebM file.')}
      onPlay={e=>{const el=e.currentTarget; if(video && (el.currentTime < video.inSec || el.currentTime >= video.outSec)) el.currentTime=video.inSec;}}
      onTimeUpdate={e=>{
        const el=e.currentTarget;
        if(!video || el.paused || el.currentTime<video.outSec) return;
        if(video.loop) el.currentTime=video.inSec;
        else el.pause();
      }}/>}
    {error && <p role="alert">{error}</p>}
    {video ? <>
      <div className="ed-clip-points">
        <Point name="Source start" value={video.inSec} min={0} max={Math.max(0,video.outSec-gap)}
          set={inSec=>updateTime(inSec,video.outSec,inSec)}/>
        <Point name="Source end" value={video.outSec} min={video.inSec+gap} max={video.durationSec}
          set={outSec=>updateTime(video.inSec,outSec,Math.max(video.inSec,outSec-.04))}/>
      </div>
      <p className="small muted">{rounded(video.outSec-video.inSec)}s selected from {rounded(video.durationSec)}s · {rounded(span)}s on scene</p>
      <Button onClick={()=>updateTime(0,video.durationSec,0)}>Reset trim</Button>
      <Segmented label="Frame the video" value={video.fit}
        options={[{value:'fit',label:'Fit frame'},{value:'fill',label:'Fill frame'}]}
        onChange={position}/>
      <label className="ed-switch"><span>Loop excerpt</span><input type="checkbox" role="switch" checked={video.loop}
        onChange={e=>set({loop:e.target.checked})}/></label>
      {!video.loop && video.outSec-video.inSec < span && <p className="small muted">The last frame holds in silence until this layer ends.</p>}
      <label className="ed-switch"><span>Include clip audio</span><input type="checkbox" role="switch" checked={video.volume>0}
        onChange={e=>set({volume:e.target.checked ? .5 : 0})}/></label>
      {video.volume>0 && <Slider label="Clip volume" min={.01} max={1} step={.01} value={video.volume} format={percent}
        onChange={volume=>set({volume},'clip-volume')}/>}
      <p className="small muted">Use scene playback to hear the mix with narration. The source player has its own mute control.</p>
    </> : <p className="small muted">This file needs a known duration for trimming. Try an MP4 with timing information.</p>}
    <LayerTiming layer={layer} />
  </section>;
}
