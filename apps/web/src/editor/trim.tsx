import type { ImageElement, VideoSettings } from '@openheygen/contracts';
import { FrameVideo } from '@openheygen/studio-core';
import { Scissors } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useApp } from '../services.tsx';
import { useEditor } from './context.tsx';
import { Popover } from './menu.tsx';

function Filmstrip({assetId,duration}:{assetId:string;duration:number}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const {store} = useApp();
  useEffect(() => {
    let cancelled = false;
    let reader: FrameVideo | undefined;
    const collect = async () => {
      const ctx = ref.current?.getContext('2d');
      const asset = await store.assets.get(assetId);
      if (!asset || !ctx || cancelled) return;
      const video = reader = new FrameVideo(asset.blob);
      try {
        for(let i=0; i<8; i++) {
          if(cancelled || !await video.seek((i+.5)/8*duration) || cancelled) break;
          const {videoWidth:w,videoHeight:h} = video.el;
          const side = Math.min(w,h);
          ctx.drawImage(video.el,(w-side)/2,(h-side)/2,side,side,i*72,0,72,72);
        }
      } finally { reader?.destroy(); reader = undefined; }
    };
    // The ranges still work if the browser cannot decode a thumbnail.
    void collect().catch(()=>undefined);
    return () => {cancelled = true; reader?.destroy(); reader=undefined;};
  },[assetId,duration,store]);
  return <canvas ref={ref} width={576} height={72} aria-hidden="true"/>;
}

export function Trim({layer,video}:{layer:ImageElement;video:VideoSettings}) {
  const {state,scene} = useEditor();
  const {inSec,outSec,durationSec} = video;
  const gap = Math.min(.1,durationSec);
  const set = (edge:'inSec'|'outSec', t:number) => {
    const next = edge==='inSec' ? Math.min(t,outSec-gap) : Math.max(t,inSec+gap);
    state.updateElement(scene.id,layer.id,{video:{...video,[edge]:Math.max(0,Math.min(next,durationSec))}}, {key:edge+':'+layer.id});
  };
  return <Popover label="Trim on canvas" trigger={<Scissors size={15}/>} width={320} className="ed-act">{close=>
    <div className="ed-form">
      <div className="ed-row"><b>Trim video</b><span className="small muted">{inSec.toFixed(2)}s – {outSec.toFixed(2)}s</span></div>
      <div className="ed-interval">
        <Filmstrip assetId={layer.clipAssetId!} duration={durationSec}/>
        <div aria-hidden="true" style={{left:inSec/durationSec*100+'%',right:100-outSec/durationSec*100+'%'}}/>
        {(['inSec','outSec'] as const).map(edge=>
          <input key={edge} type="range" aria-label={edge==='inSec'?'Trim start':'Trim end'} aria-valuetext={video[edge].toFixed(2)+' seconds'}
            min={0} max={durationSec} step={.01} value={video[edge]} onChange={e=>set(edge,e.currentTarget.valueAsNumber)}/>)}
      </div>
      <button type="button" className="btn btn-primary" onClick={close}>Done</button>
    </div>}
  </Popover>;
}
