import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../services.tsx';
import { transcribeWords } from '../../pages/common/transcribe.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { EditBar, type useEdits } from '../common/edits.tsx';
import { Output, type Media } from '../common/files.tsx';
import { highlights } from './segments.ts';
import { exportShot } from './export.ts';
import { importWords, phrases, shotTimeline, timedWords, type Shot, type initialClips } from './takes.ts';
import { RATE } from '../../pages/cleanup/speech.ts';

interface Options {
  media:Media; max:number; minimum:number; style:number;
  edits:ReturnType<typeof useEdits<typeof initialClips>>; position:number;
  seek:(time:number)=>void; lock:(active:boolean)=>void;
}

export function EditClips({media,max,minimum,edits,style,seek,position,lock}:Options) {
  const {store}=useApp();
  const task = useTask();
  const {patch,value} = edits;
  const [speaker,nameSpeaker]=useState('');
  useEffect(()=>{lock(task.busy);return ()=>lock(false);},[task.busy,lock]);
  const {start,end,words,removed,focus,positions,queue,shape,notes} = value;
  const [result,show]=useState<Blob>();
  const [status,report]=useState(''), [progress,tick]=useState(0);
  const speakers = useMemo(()=>[...new Set(words.flatMap(w=>w.speaker ? [w.speaker] : []))],[words]);
  const picks=useMemo(()=>highlights(phrases(words,removed),notes,media.seconds,max,minimum),[words,removed,notes,media,max,minimum]);
  useEffect(()=>{task.cancel();show(undefined);report('');},[media,task.cancel]);
  useEffect(()=>{show(undefined);},[value]);
  const shot:Shot={start,end,style,words,removed,positions,focus,
    width:shape.startsWith('16')?1280:720,height:shape.startsWith('9')?1280:720};
  let duration = 0;
  try {duration = shotTimeline(shot,media.seconds).length / RATE;} catch { /* User is typing a range. */ }
  const load=(file?:File)=>void task.run(async({signal})=>{
    report('Reading transcript…');
    if (file && file.size>2000000) throw Error('Use subtitles under 2 MB.');
    const rows=file ? importWords(await file.text(),media.seconds)
      : timedWords(await transcribeWords(media,signal,report),media.seconds);
    signal.throwIfAborted();
    patch({words:rows,removed:new Set(),positions:new Map(),style:style?value.style:'Subtle Gray'});
    report('');
  });
  const render=(batch:boolean)=>void task.run(async({signal})=>{
    show(undefined);
    const list=batch?queue:[shot];
    for (const [i,take] of list.entries()) {
      report('Rendering clip ' + (i+1) + ' of ' + list.length + '…');tick(0);
      const blob=await exportShot(media,take,signal,tick);
      signal.throwIfAborted();
      if (batch) {
        await store.addAsset({name:media.name+' · '+take.start.toFixed(2)+'–'+take.end.toFixed(2)+'.webm',kind:'video',blob});
        signal.throwIfAborted();
        patch({queue:list.slice(i+1)});
      } else show(blob);
    }
    report(batch ? list.length + ' clips saved to the library.' : '');
  });
  return <>
    <section className="mg-result cl-edit">
      <EditBar edits={edits} id="clipping" data={{media,settings:value,position}} disabled={task.busy}/>
      <fieldset disabled={task.busy}>
        <p>Transcribe here with a small speech model downloaded on first use, or add your own subtitles.</p>
        <button className="md-btn" onClick={()=>{if(confirm('Load the speech model from Hugging Face? The recording stays on this device. This replaces the current transcript.'))load();}}>Automatic transcription</button>
        <label className="mg-field">Add timed captions for keyword highlights and subtitles<input type="file" accept=".srt,.vtt" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)load(file);}}/></label>
        {!!words.length && <>
          <h3>Suggested moments</h3>
          <div className="cl-picks">{picks.map((p,i)=><button className="md-btn" key={p.start} onClick={()=>{patch({start:p.start,end:p.end});seek(p.start);}}>
            #{i+1} · {p.start.toFixed(2)}s · {p.text.slice(0,64)}</button>)}</div>
          <h3>Transcript</h3>
          <p>Click a word to cut or restore it. A line with one timestamp is edited as a whole. Use speaker names followed by a colon to follow their turns.</p>
          <div className="cl-words">{words.map((word,i)=><button key={i} aria-pressed={removed.has(i)} title={word.start.toFixed(2)+'s'} onClick={()=>{
            const next=new Set(removed);if(next.has(i))next.delete(i);else next.add(i);patch({removed:next});seek(word.start);
          }}>{word.speaker && word.speaker+': '}{word.text}</button>)}</div>
          <button disabled={!removed.size} className="md-btn" onClick={()=>patch({removed:new Set()})}>Restore all words</button>
        </>}
        <h3>Framing</h3>
        <p>Choose where to crop, from left to right or top to bottom. Speaker positions switch automatically at each named cue.</p>
        <label>Default crop · {focus}%<input type="range" value={focus} onChange={e=>patch({focus:+e.target.value})}/></label>
        {speakers.map(s=><label key={s}>{s} · {positions.get(s)??focus}%<input type="range" aria-label={'Follow '+s} value={positions.get(s)??focus} onChange={e=>{
          patch({positions:new Map(positions).set(s,+e.target.value)});seek(words.find(w=>w.speaker===s)!.start);
        }}/></label>)}
        <div className="pg-row">
          <label>Start (s)<input className="input" type="number" step=".01" min={0} value={start} onChange={e=>patch({start:Number(e.target.value)})}/></label>
          <label>End (s)<input className="input" type="number" step=".01" value={end} onChange={e=>patch({end:Number(e.target.value)})}/></label>
          <strong>{duration ? duration.toFixed(2)+'s after cuts' : 'Keep at least 0.1 seconds inside the clip.'}</strong>
        </div>
        {!!words.length && <div className="pg-row">
          <label>Speaker for this range<input className="input" value={speaker} onChange={e=>nameSpeaker(e.target.value)} maxLength={40} placeholder="Name"/></label>
          <button className="md-btn" disabled={!duration || !words.some(w=>w.start<end && w.end>start)}
            onClick={()=>patch({words:words.map(w=>w.start<end && w.end>start ? {...w,speaker:speaker.trim() || undefined} : w)})}>
            {speaker.trim()?'Assign speaker':'Clear speakers'}
          </button>
        </div>}
        <div className="pg-row">
          <button className="md-dark" disabled={!duration} onClick={()=>render(false)}>Export clip</button>
          <button className="md-btn" disabled={!duration || queue.length>=10} onClick={()=>patch({queue:[...queue,shot]})}>Add to batch</button>
        </div>
        {queue.map((take,i)=><div key={i} className="pg-row">Clip {i+1} · {take.start.toFixed(2)}–{take.end.toFixed(2)}s · {take.width} × {take.height}
          <button className="md-btn" onClick={()=>patch({queue:queue.filter((_,j)=>j!==i)})}>Remove clip {i+1}</button></div>)}
        {!!queue.length && <button className="md-dark" onClick={()=>render(true)}>Save batch to library ({queue.length})</button>}
      </fieldset>
      {task.busy && <div className="pg-row"><progress max={1} value={progress}/><button className="md-btn" onClick={()=>{task.cancel();report('');}}>Cancel</button></div>}
      {task.error ? <p role="alert">{task.error}</p> : status && <p role="status">{status}</p>}
    </section>
    {result && <Output blob={result} title="Clip"/>}
  </>;
}
