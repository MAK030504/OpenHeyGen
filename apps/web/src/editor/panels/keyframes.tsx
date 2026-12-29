import { MOTION_CURVES, type LayerEffects, type MotionCurve, type MotionKey } from '@openheygen/contracts';
import { layerTiming, motionAt, sceneDuration } from '@openheygen/studio-core';
import { Button, IconButton } from '@openheygen/ui-theme';
import { Diamond, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { useEditor, usePlayer } from '../context.tsx';
import { Dial, Fold } from '../controls.tsx';
import { AVATAR } from '../state.ts';

const LABEL: Record<MotionCurve,string> = {
  linear:'Constant speed', in:'Speed up', out:'Slow down', smooth:'Ease in and out', bounce:'Bounce', hold:'Hold until next point',
};

/** Intentionally copy effects alone, never the layer ID, media or script timing. */
function snapshot(effects: LayerEffects): Required<LayerEffects> {
  return {
    enter: effects.enter ?? 'none', exit: effects.exit ?? 'none',
    zoom: !!effects.zoom, transitionMs: effects.transitionMs ?? 400,
    opacity: effects.opacity ?? 1, keyframes: effects.keyframes?.map(k=>({...k})) ?? [],
  };
}

export function Keyframes() {
  const { scene, sceneIndex, element, state, player, project, live, openTool, setView, page } = useEditor();
  const { toast } = useApp();
  const [name,setName] = useState('');
  const here = usePlayer(player, s=>page === 'keyframes' ? s.time : 0);
  if (!element && !scene.avatarId) return <div className="ed-stack">
    <p className="small">Choose a layer to animate, or add one to this scene.</p>
    {scene.elements.map(layer=><Button key={layer.id} onClick={()=>state.select(scene.id,layer.id)}>{layer.name}</Button>)}
    <Button onClick={()=>openTool('elements')}>Add text or a shape</Button>
    <Button onClick={()=>openTool('media')}>Add a picture or clip</Button>
    <Button onClick={()=>openTool('avatar','replace')}>Choose a presenter</Button>
  </div>;
  const active = live.scenes[sceneIndex]!;
  const seconds = sceneDuration(active);
  const {from,to} = element ? layerTiming(active,element) : {from:0,to:1};
  const length = seconds*(to-from);
  const position = Math.max(0,Math.min(100,Math.round(100*(here-seconds*from)/Math.max(.001,length))));
  const at = position/100;
  const target = element ?? scene.layout;
  const keys = target.keyframes ?? [];
  const selected = keys.find(k=>k.at===at);
  const presets = project.motionPresets ?? [];
  const seek = (toPosition: number) => {
    player.pause();
    const inPoint = seconds*from;
    player.seek(inPoint + Math.min(length*toPosition, Math.max(0,length-.0001)));
  };
  const change = (patch: LayerEffects,group?: string)=>{
    const option = group ? {key:`motion:${scene.id}:${element?.id ?? AVATAR}:${group}`} : {};
    if (element) state.updateElement(scene.id,element.id,patch,option);
    else state.updateScene(scene.id,{layout:{...scene.layout,...patch}},option);
  };
  const write = (patch: Partial<MotionKey>) => {
    if (!selected && keys.length>=51) return;
    const point = {...motionAt(keys,at), ...patch, at};
    seek(at);
    change({keyframes:[...keys.filter(k=>k.at!==at),point].sort((a,b)=>a.at-b.at)}, selected ? at+'-'+Object.keys(patch).join('-') : undefined);
  };
  const save = () => {
    if (!name.trim() || presets.length>=24) return;
    const entry = {name:name.trim(),effects:snapshot(target)};
    state.update(p=>({...p,motionPresets:[...presets,entry]}));
    setName('');
    toast('Saved motion in this project');
  };
  return <div className="ed-stack">
    <label className="field">Animate layer
      <select className="input" value={element?.id ?? AVATAR} onChange={e=>state.select(scene.id,e.target.value)}>
        {scene.avatarId && <option value={AVATAR}>Avatar</option>}
        {scene.elements.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
    </label>
    <div className="ed-row">
      <Button onClick={()=>openTool('ai','motion')}>Describe motion</Button>
      <Button onClick={()=>{seek(0);setView('canvas');player.toggle();}}><Play size={13}/> Preview</Button>
    </div>
    <p className="small muted">Set two points to move between them. Positions follow the visible {length.toFixed(2)} seconds of this layer.</p>
    <Dial label="Layer time" unit="%" max={100} value={position} onChange={v=>seek(Math.round(v)/100)}/>
    {keys.length>0 && <div className="ed-row ed-points" role="group" aria-label="Saved keyframes">
      {keys.map(k=><button key={k.at} type="button" aria-pressed={k===selected} onClick={()=>seek(k.at)}>
        <Diamond size={12} fill={k===selected?'currentColor':'none'}/>{Math.round(k.at*100)}%
      </button>)}
    </div>}
    {selected ? <>
      <Dial label="Move across" unit="%" min={-100} max={100} value={selected.dx*100} onChange={v=>write({dx:v/100})}/>
      <Dial label="Move down" unit="%" min={-100} max={100} value={selected.dy*100} onChange={v=>write({dy:v/100})}/>
      <Dial label="Scale" unit="%" min={25} max={250} value={selected.scale*100} onChange={v=>write({scale:v/100})}/>
      <Dial label="Point opacity" unit="%" max={100} value={selected.opacity*100} onChange={v=>write({opacity:v/100})}/>
      <label className="field">Motion to next point
        <select className="input" value={selected.curve} onChange={e=>write({curve:e.target.value as MotionCurve})}>
          {MOTION_CURVES.map(c=><option key={c} value={c}>{LABEL[c]}</option>)}
        </select>
      </label>
      <Button onClick={()=>change({keyframes:keys.filter(k=>k.at!==at)})}>Remove keyframe</Button>
    </> : <Button variant="primary" disabled={keys.length>=51 || length<=0} onClick={()=>write({})}><Diamond size={15}/>Add keyframe</Button>}
    {keys.length>=51 && <p className="small">Remove a point before adding another.</p>}
    <Fold title="Saved motion">
      <label className="field">Motion name
        <input className="input" value={name} maxLength={48} onChange={e=>setName(e.target.value)} />
      </label>
      <Button disabled={!name.trim() || presets.length>=24 || presets.some(p=>p.name===name.trim())} onClick={save}>Save motion</Button>
      {presets.map((p,i)=><div className="ed-row" key={i}>
        <Button onClick={()=>{change(snapshot(p.effects));seek(.5);}}>Apply {p.name}</Button>
        <IconButton label={'Remove '+p.name} onClick={()=>state.update(doc=>({...doc,motionPresets:presets.filter((_,j)=>j!==i)}))}><Trash2 size={14}/></IconButton>
      </div>)}
    </Fold>
  </div>;
}
