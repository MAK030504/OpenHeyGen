import { Pause, Play, Square, X } from 'lucide-react';
import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { useUrl } from '../../modules/common/files.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { useApp } from '../../services.tsx';
import { useCapture, type Captured } from '../capture.ts';
import { useEditor } from '../context.tsx';
import { clock } from '../geometry.ts';
import { stopSound } from '../sound.ts';
import { videoLayer } from '../video-layer.ts';

export default function RecorderPanel() {
  const { scene, state, project, sceneIndex, player, view } = useEditor();
  const { store, toast } = useApp();
  const task = useTask();
  const capture = useCapture('screen');
  const [mic,include] = useState(false);
  const [review,show] = useState<Captured>();
  const url = useUrl(review?.blob);
  const {busy,discard} = capture;
  useEffect(()=>{
    if(!busy || view==='tools') return;
    const media=matchMedia('(max-width: 1023px)');
    const check=()=>{ if (media.matches) discard(); };
    check();
    media.addEventListener('change',check);
    return ()=>media.removeEventListener('change',check);
  },[view,busy,discard]);

  const add = (blob:Blob,name:string,voice=false) => task.run(async({signal})=>{
    const layer=await videoLayer(store,project,name,blob);
    signal.throwIfAborted();
    if(voice && layer.video) layer.video.volume=1;
    state.addElements(scene.id,[layer]);
    show(undefined);
    toast('Clip added to scene '+(sceneIndex+1));
  });
  const record=async()=>{
    player.pause();
    stopSound();
    const result=await capture.record(mic);
    if(result)show(result);
  };
  const supported=typeof MediaRecorder!=='undefined' && !!navigator.mediaDevices?.getDisplayMedia;
  return <div className="ed-form" aria-label="Screen capture">
    <h3>{review?'Review your recording':'Capture your screen'}</h3>
    {!review && <p className="small muted">Hide private details before sharing. Choose a window, a tab or your screen. Keep Studio visible while recording.</p>}
    {review ? <>
      {url && <video aria-label="Recording preview" className="ed-review" src={url} controls playsInline/>}
      <p className="small">{clock(review.seconds)} · {review.microphone?'Microphone included once in the clip audio.':'Silent screen recording.'} Scene narration stays separate.</p>
      <Button block variant="primary" disabled={task.busy} onClick={()=>void add(review.blob,'Screen recording',review.microphone)}>Add to scene {sceneIndex+1}</Button>
      <Button block disabled={task.busy} onClick={()=>show(undefined)}>Discard recording</Button>
    </> : capture.active ?
      <><p role="status" className="small">{capture.paused?'Recording paused. Resume when ready.':'Recording your screen. Stop to review before adding it.'}</p>
      <div className="ed-capture">
        <span role="timer" aria-label="Recording time">{clock(capture.seconds)}</span>
        <button aria-label="Stop and review" title="Stop and review" className="ed-stop" type="button" onClick={capture.finish}><Square size={15} fill="currentColor"/></button>
        <button aria-label={capture.paused?'Resume recording':'Pause recording'} title={capture.paused?'Resume':'Pause'} type="button" onClick={capture.toggle}>{capture.paused?<Play size={16}/>:<Pause size={16}/>}</button>
        <button aria-label="Cancel recording" title="Cancel recording" type="button" onClick={capture.discard}><X size={16}/></button>
      </div></> : supported ? <>
        <label className="ed-switch"><span>Include microphone</span>
          <input type="checkbox" role="switch" checked={mic} disabled={busy || task.busy} onChange={e=>include(e.target.checked)}/>
        </label>
        {mic && <p className="small muted">Only microphone sound will be recorded. It stays with the video layer. You can mute it in Media.</p>}
        {busy ? <Button onClick={capture.discard}>Cancel request</Button> :
          <Button block variant="primary" disabled={task.busy} onClick={()=>void record()}>Record screen</Button>}
      </> : <p className="small">Screen sharing needs a desktop browser and a secure connection.</p>}
    {!review && !busy && <label className="field">Import a video
      <input type="file" className="input" disabled={task.busy} accept="video/*" onChange={e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if(file)void add(file,file.name);
      }}/>
    </label>}
    {(capture.error || task.error) && <Notice tone="danger">{capture.error ?? task.error}</Notice>}
  </div>;
}
