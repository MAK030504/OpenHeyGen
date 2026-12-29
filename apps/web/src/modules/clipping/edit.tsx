import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../services.tsx';
import { transcribeWords } from '../../pages/common/transcribe.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { EditBar, type useEdits } from '../common/edits.tsx';
import { Output, type Media } from '../common/files.tsx';
import { highlights } from './segments.ts';
import { frame, issue, renderClips, shapes, styles } from './clip.ts';
import { importWords, phrases, shotTimeline, timedWords, type ClipPreview, type Shot, type initialClips } from './takes.ts';
import { RATE } from '../../pages/cleanup/speech.ts';

interface Options {
  media:Media; max:number; minimum:number; style:number;
  edits:Omit<ReturnType<typeof useEdits<typeof initialClips>>, 'reset'>; player:ClipPreview;
  readPlayer:()=>ClipPreview;
  seek:(time:number)=>void; lock:(active:boolean)=>void; preview:()=>void; pause:()=>void; disabled:boolean;
}

export function EditClips({media,max,minimum,edits,style,seek,player,readPlayer,lock,preview,pause,disabled}:Options) {
  const {store}=useApp();
  const task = useTask();
  const {patch,value} = edits;
  const wordList=useRef<HTMLDivElement>(null);
  const transcript=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if (wordList.current) wordList.current.scrollTop=player.wordsScroll ?? 0;
    if (transcript.current) transcript.current.scrollTop=player.transcriptScroll ?? 0;
  },[media,player.wordsScroll,player.transcriptScroll]);
  const snapshot=()=>{
    edits.finishGesture();
    return {media,settings:value,...readPlayer(),
      wordsScroll:wordList.current?.scrollTop, transcriptScroll:transcript.current?.scrollTop};
  };
  useEffect(()=>{lock(task.busy);return ()=>lock(false);},[task.busy,lock]);
  const {start,end,words,removed,focus,positions,queue,shape,notes,mp4,speaker} = value;
  const [result,show]=useState<Blob[]>([]);
  const [status,report]=useState(''), [progress,tick]=useState<number>();
  const speakers = useMemo(()=>[...new Set(words.flatMap(w=>w.speaker ? [w.speaker] : []))],[words]);
  const picks=useMemo(()=>highlights(phrases(words,removed),notes,media.seconds,max,minimum),[words,removed,notes,media,max,minimum]);
  useEffect(()=>{task.cancel();show([]);report('');},[media,task.cancel]);
  useEffect(()=>{show([]);},[value]);
  const {width,height,axis}=frame({shape,media,crop:focus});
  const shot:Shot={start,end,style,words,removed,positions,focus,width,height,mp4};
  const error=issue(media,shot);
  const select=(take:Shot)=>{
    const {start,end,words,removed,positions,focus,style,width,height,mp4}=take;
    patch({start,end,words,removed,positions,focus,mp4:!!mp4,style:styles[style]!,
      shape:shapes[height>width?0:width>height?1:2]!});
    seek(start);
  };
  let duration = 0;
  try {duration = shotTimeline(shot,media.seconds).length / RATE;} catch { /* User is typing a range. */ }
  const load=(file?:File)=>void task.run(async({signal})=>{
    tick(undefined);
    pause();
    report('Reading transcript…');
    if (file && !/\.(srt|vtt)$/i.test(file.name)) throw Error('Choose an SRT or WebVTT file.');
    if (file && file.size>2000000) throw Error('Use subtitles under 2 MB.');
    const rows=file ? importWords(await file.text(),media.seconds)
      : timedWords(await transcribeWords(media,signal,report),media.seconds);
    signal.throwIfAborted();
    patch({words:rows,removed:new Set(),positions:new Map(),style:style?value.style:'Subtle Gray'});
    report('');
  });
  const render=(mode:'single'|'batch'|'library')=>void task.run(async({signal})=>{
    pause();
    tick(0);
    show([]);
    const list=mode==='single'?[shot]:queue;
    const blobs=await renderClips(media,list,signal,(fraction,i)=>{
      report('Rendering clip ' + (i+1) + ' of ' + list.length + '…');
      tick(fraction);
    },mode==='library'?async(blob,take,i)=>{
      const extension=blob.type.includes('mp4')?'.mp4':'.webm';
      await store.addAsset({name:media.name+' · '+take.start.toFixed(2)+'–'+take.end.toFixed(2)+extension,kind:'video',blob});
      signal.throwIfAborted();
      patch({queue:list.slice(i+1)});
    }:undefined);
    signal.throwIfAborted();
    show(blobs);
    report(mode==='library' ? list.length + ' clips saved to the library.' : '');
  });
  return <>
    <section className="mg-result cl-edit">
      <EditBar edits={edits} id="clipping" snapshot={snapshot} onSaving={lock}
        closeTo="#/apps" disabled={task.busy || disabled}/>
      <fieldset disabled={task.busy || disabled} onBlurCapture={edits.finishGesture} onPointerUp={edits.finishGesture}>
        {media.seconds<=3600 ? <>
          <p>Transcribe on this device with Whisper Tiny, a 44 MB download on first use, or add your own subtitles.</p>
          <button className="md-btn" onClick={()=>{if(confirm('Load the speech model from Hugging Face? The recording stays on this device. This replaces the current transcript.'))load();}}>Automatic transcription</button>
        </> : <p>Automatic transcription works on videos up to one hour. Add a subtitle file for this recording.</p>}
        <label className="mg-field">Add timed captions for keyword highlights and subtitles<input type="file" accept=".srt,.vtt" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)load(file);}}/></label>
        {!!words.length && <>
          <h3>Suggested moments</h3>
          <div className="cl-picks">{picks.map((p,i)=><button className="md-btn" key={p.start} onClick={()=>{patch({start:p.start,end:p.end});seek(p.start);}}>
            #{i+1} · {p.start.toFixed(2)}s · {p.text.slice(0,64)}</button>)}</div>
          <h3>Transcript</h3>
          <p>Click a word to cut or restore it. A line with one timestamp is edited as a whole. Use speaker names followed by a colon to follow their turns.</p>
          <div className="cl-words" ref={wordList}>{words.map((word,i)=><button key={i} aria-pressed={removed.has(i)} title={word.start.toFixed(2)+'s'} onClick={()=>{
            const next=new Set(removed);if(next.has(i))next.delete(i);else next.add(i);patch({removed:next});seek(word.start);
          }}>{word.speaker && word.speaker+': '}{word.text}</button>)}</div>
          <h3>Edit captions</h3>
          <div className="cl-transcript" ref={transcript}>{words.map((word,i)=>
            <div key={i} className="cl-line">
              <button className="md-btn" onClick={()=>seek(word.start)}>{word.start.toFixed(2)}s</button>
              <div className="md-box"><input type="text" aria-label={'Caption '+(i+1)} value={word.text}
                onChange={e=>patch({words:words.with(i,{...word,text:e.target.value})},'caption-'+i)}/></div>
            </div>)}</div>
          <button disabled={!removed.size} className="md-btn" onClick={()=>patch({removed:new Set()})}>Restore all words</button>
        </>}
        <h3>Framing</h3>
        <p>Choose where to crop, from left to right or top to bottom. Speaker positions switch automatically at each named cue.</p>
        {axis && <label>{axis==='horizontal'?'Horizontal framing':'Vertical framing'} · {focus}%
          <input type="range" value={focus} onChange={e=>patch({focus:+e.target.value},'focus')}/></label>}
        {axis && speakers.map(s=><label key={s}>{s} · {positions.get(s)??focus}%<input type="range" aria-label={'Follow '+s} value={positions.get(s)??focus} onChange={e=>{
          patch({positions:new Map(positions).set(s,+e.target.value)},'speaker-'+s);seek(words.find(w=>w.speaker===s)!.start);
        }}/></label>)}
        <div className="pg-row">
          <label>Start (s)<input className="input" type="number" step=".001" min={0} max={media.seconds} value={start} onChange={e=>patch({start:Number(e.target.value)},'start')}/></label>
          <label>End (s)<input className="input" type="number" step=".001" min={0} max={media.seconds} value={end} onChange={e=>patch({end:Number(e.target.value)},'end')}/></label>
          <label>File type<select className="input" value={mp4?'MP4':'WebM'} onChange={e=>patch({mp4:e.target.value==='MP4'})}>
            <option>WebM</option><option>MP4</option>
          </select></label>
          <strong>{duration ? duration.toFixed(2)+'s after cuts' : 'Keep at least 0.1 seconds inside the clip.'}</strong>
        </div>
        <div className="pg-row">
          <button className="md-btn" onClick={()=>patch({start:readPlayer().position})}>Set start here</button>
          <button className="md-btn" onClick={()=>patch({end:readPlayer().position})}>Set end here</button>
          <button className="md-btn" disabled={!duration} onClick={preview}>Preview clip</button>
        </div>
        {!!words.length && <div className="pg-row">
          <label>Speaker for this range<input className="input" value={speaker} onChange={e=>patch({speaker:e.target.value},'speaker')} maxLength={40} placeholder="Name"/></label>
          <button className="md-btn" disabled={!duration || !words.some(w=>w.start<end && w.end>start)}
            onClick={()=>patch({words:words.map(w=>w.start<end && w.end>start ? {...w,speaker:speaker.trim() || undefined} : w)})}>
            {speaker.trim()?'Assign speaker':'Clear speakers'}
          </button>
        </div>}
        {error && <p role="status">{error}</p>}
        <div className="pg-row">
          <button className="md-dark" disabled={!duration || !!error} onClick={()=>render('single')}>Export clip</button>
          <button className="md-btn" disabled={!duration || !!error || queue.length>=10} onClick={()=>patch({queue:[...queue,shot]})}>Add to batch</button>
        </div>
        {!!queue.length && <>
          <h3>Batch · {queue.length}</h3>
          <p>Each clip keeps its own edits. Open a clip to adjust it, then update it in the batch.</p>
          {queue.map((take,i)=><div key={i} className="pg-row">
            <button className="md-btn" onClick={()=>select(take)}>Clip {i+1} · {take.start.toFixed(2)}–{take.end.toFixed(2)}s · {take.width} × {take.height} · {take.mp4?'MP4':'WebM'}</button>
            <button className="md-btn" disabled={!duration || !!error}
              onClick={()=>patch({queue:queue.map((item,j)=>i===j?shot:item)})}>Update clip {i+1}</button>
            <button className="md-btn" onClick={()=>patch({queue:queue.filter((_,j)=>j!==i)})}>Remove clip {i+1}</button>
          </div>)}
          <div className="pg-row">
            <button className="md-dark" onClick={()=>render('batch')}>Export batch</button>
            <button className="md-btn" onClick={()=>render('library')}>Save batch to library ({queue.length})</button>
          </div>
        </>}
      </fieldset>
      {task.busy && <div className="pg-row"><progress max={1} value={progress}/><button className="md-btn" onClick={()=>{task.cancel();report('');}}>Cancel</button></div>}
      {task.error ? <p role="alert">{task.error}</p> : status && <p role="status">{status}</p>}
    </section>
    {result.map((blob,i)=><Output key={i} blob={blob} title={result.length===1?'Clip':'Clip '+(i+1)}/>)}
  </>;
}
