import { Link, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { CloudUp } from '../../shell/icons.tsx';
import { inspect, Output, useUrl, type Media } from '../common/files.tsx';
import { DraftBar, Example, useVideoInput } from '../common/media-draft.tsx';
import { useToolDraft } from '../../pages/common/tool-draft.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { readTimed } from '../../pages/translate/timed.ts';
import { captionColors, highlights, paintCaptions, type Cue } from './segments.ts';
import { defaults, frame, issue, lengths, limit, renderClips, shapes, styles, type ClipDraft, type Range } from './clip.ts';
import { TranscribeButton } from '../../pages/common/transcribe-button.tsx';
import { Drop } from '../common/float.tsx';
import { Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './clipping.css';

function Sample({style}:{style:number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0,0,240,132);
    paintCaptions([{start:0,end:1,text:'Tell it in your own words'}],style,0,.64,
      {scale:3,font:'system-ui',color:captionColors[style-1]!})(ctx,0);
  },[style]);
  return <canvas width={240} height={132} ref={canvas} className="cl-sample" aria-hidden="true"/>;
}

export default function ClippingScreen() {
  const draft = useToolDraft('clips', defaults);
  const {media, length, shape, style, crop, notes, start, end, cues, ranges, mp4} = draft.value;
  const max = limit(length);
  const total = media?.seconds ?? 0;
  const {width,height,axis,position} = frame(draft.value);
  const {set} = draft;
  const edit = (patch: Partial<ClipDraft>) => set(doc=>({...doc,...patch}));
  const [link,setLink] = useState('');
  const open = (media:Media, cues:Cue[]=[]) => {
    set(doc=>({...doc, media, cues, position:0, crop:50, ranges:[], start:0, end:Math.min(media.seconds,limit(doc.length)),
      style:cues.length ? doc.style || 1 : doc.style}));
    setLink('');
  };
  const file = useVideoInput(open);
  const url = useUrl(media?.blob);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [now,at] = useState(0);
  const previewing = useRef(false);
  const reader = useTask(), job = useTask();
  const [progress,tick] = useState(0);
  const [results,output] = useState<Blob[]>([]);
  const busy = job.busy || reader.busy;
  const valid = start>=0 && end>start && end<=total+.001;
  const picks = highlights(cues,notes,total,max);
  const seek = (seconds:number) => {
    if (video.current) video.current.currentTime = seconds;
    at(seconds);
  };
  const select = ({start,end}:Range) => {
    edit({start,end});
    seek(start);
  };
  useEffect(()=>{
    const ctx = overlay.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0,0,width,height);
    paintCaptions(cues,style,0)(ctx,now);
  },[now,width,height,style,cues,url]);
  useEffect(()=>{
    output([]);
    previewing.current=false;
  },[media,cues,style,shape,crop,start,end,ranges,mp4]);
  const render = (batch:Range[]) => job.run(async({signal})=>{
    video.current?.pause();
    tick(0);
    output([]);
    const files = await renderClips(draft.value,batch,signal,tick);
    signal.throwIfAborted();
    output(files);
  });
  const fetchClip = () => reader.run(async({signal})=>{
    if (!URL.canParse(link) || !/^https:\/\//i.test(link.trim())) throw Error('Use a direct HTTPS link to a video file.');
    const address = new URL(link);
    if (address.username || address.password) throw Error('Use a video link without account information.');
    const response = await fetch(address,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
      .catch(()=>{throw Error('This link cannot be read here. Download the video and choose the file instead.');});
    if (!response.ok || Number(response.headers.get('content-length'))>512*1024**2)
      throw Error('No readable video under 512 MB at this address.');
    const media = await inspect(await response.blob(),address.hostname);
    signal.throwIfAborted();
    open(media);
  });
  const addCaptions = (next:Cue[]) => set(doc=>doc.media!==media ? doc : {...doc,cues:next,style:doc.style||1});
  const upload = (item:File) => reader.run(async({signal})=>{
    if (item.size > 2000000) throw Error('Use subtitles under 2 MB.');
    if (!/\.(srt|vtt)$/i.test(item.name)) throw Error('Choose an SRT or WebVTT file.');
    const data = readTimed(await item.text(),item.name,total);
    signal.throwIfAborted();
    addCaptions(data);
  });
  const play = () => reader.run(async()=>{
    const source = video.current;
    if (!source) return;
    seek(start);
    previewing.current = true;
    await source.play();
  });
  if (!draft.ready) return <p role="status">Opening your edits…</p>;
  return <AppPage title="AI Clipping" className="md">
    <p className="md-sub">Choose a moment, frame the shot and export short clips with optional captions.</p>
    <DraftBar draft={draft} locked={busy}
      snapshot={()=>({...draft.value,position:video.current?.currentTime ?? draft.value.position})}/>
    <fieldset className="cl-controls" disabled={busy}>
      <div className="cl">
        <section className="cl-video" aria-label="Your video" {...(!busy && file.drop)}>
          {file.input}
          <div className="cl-drop">
            {media ? <>
              <div className="cl-film" style={{aspectRatio:width/height,width:'min(100%, '+(295*width/height)+'px)'}}>
                <video ref={video} src={url || undefined} controls playsInline
                  style={{objectPosition:position.x*100+'% '+position.y*100+'%'}}
                  onLoadedMetadata={()=>seek(draft.value.position)}
                  onPause={()=>{previewing.current=false;}}
                  onTimeUpdate={e=>{
                    const el = e.currentTarget;
                    if (previewing.current && el.currentTime >= end) el.pause();
                    at(el.currentTime);
                  }}/>
                <canvas ref={overlay} width={width} height={height} aria-hidden="true"/>
              </div>
              <small>{media.name} · {total.toFixed(2)}s</small>
              <div className="cl-buttons">
                <button className="md-btn" onClick={file.choose}>Replace</button>
                <button className="md-btn" onClick={file.library}>Library</button>
              </div>
            </> : <>
              <i aria-hidden="true"><CloudUp size={22}/></i>
              <h2>Drop a recording here</h2>
              <p>MP4, MOV or WebM, up to 512 MB and two hours.</p>
              <button onClick={file.choose} className="md-dark">Browse local files</button>
              <button className="md-btn" onClick={file.library}>Library</button>
              <Example load={async (blob,name)=>{
                const media = await inspect(blob,name);
                open(media,[
                  {start:0,end:1.65,text:'Take a quiet moment.'},
                  {start:1.65,end:media.seconds,text:'Listen to the waves, and breathe in the fresh sea air.'},
                ]);
              }}/>
            </>}
          </div>
          <p className="cl-or">Or</p>
          <div className="md-box cl-link"><Link size={16} aria-hidden="true"/>
            <input type="url" aria-label="Link to a video" placeholder="Paste a direct video link"
              onKeyDown={e=>{if(e.key==='Enter')void fetchClip();}} value={link} onChange={e=>setLink(e.target.value)}/>
          </div>
          {link && <button className="md-btn" onClick={()=>void fetchClip()}>Load video link</button>}
        </section>
        <section className="cl-set" aria-label="Your clips">
          <div className="cl-row">
            <div><h2>Target length</h2><Drop label="Clip duration" value={length} options={lengths}
              onChange={length=>edit({length,end:Math.min(total,start+limit(length))})}/></div>
            <div><h2>Output format</h2><Switch label="Output Format" value={shape} onChange={shape=>edit({shape})}
              options={shapes.map(value=>({value}))}/></div>
          </div>
          {media && axis && <label className="mg-field">{axis==='horizontal'?'Horizontal framing':'Vertical framing'}
            <input type="range" min="0" max="100" value={crop} onChange={e=>edit({crop:Number(e.target.value)})}/>
          </label>}
          <h2>Caption style</h2>
          <div className="cl-styles" role="group" aria-label="Caption Style">{styles.map((name,i)=>
            <button key={name} type="button" aria-pressed={i===style} onClick={()=>edit({style:i})}>
              {i ? <Sample style={i}/> : <span className="cl-none"><X size={20} aria-hidden="true"/></span>}{name}
            </button>)}
          </div>
          <label className="md-label" htmlFor="cl-notes">Keywords for suggested clips</label>
          <div className="md-box"><input type="text" id="cl-notes" placeholder="For example, waves or fresh air"
            value={notes} onChange={e=>edit({notes:e.target.value})}/></div>
          <p className="mg-hint">Suggestions use caption length, punctuation and matching words of four letters or more.</p>
        </section>
      </div>
      {media && <section className="cl-edit">
        <div className="cl-buttons">
          <label>Start (s)<input className="input" type="number" step=".01" min={0} max={total}
            value={start} onChange={e=>edit({start:Number(e.target.value)})}/></label>
          <label>End (s)<input className="input" type="number" step=".01" min={0} max={total}
            value={end} onChange={e=>edit({end:Number(e.target.value)})}/></label>
          <label>File type<select className="input" value={mp4?'MP4':'WebM'} onChange={e=>edit({mp4:e.target.value==='MP4'})}>
            <option>WebM</option><option>MP4</option>
          </select></label>
          <Button disabled={!valid} onClick={()=>void play()}>Preview clip</Button>
          <button className="md-dark" disabled={!valid} onClick={()=>void render([{start,end}])}>Export clip</button>
        </div>
        {issue(draft.value,{start,end}) && <p role="status">{issue(draft.value,{start,end})}</p>}
        <div className="cl-buttons">
          <Button onClick={()=>edit({start:now})}>Set start here</Button>
          <Button onClick={()=>edit({end:now})}>Set end here</Button>
          <Button disabled={!valid || ranges.some(r=>r.start===start&&r.end===end)}
            onClick={()=>edit({ranges:[...ranges,{start,end}]})}>Add to batch</Button>
        </div>
        {!!ranges.length && <>
          <h2>Batch · {ranges.length}</h2><small>All clips use the current framing, captions and file type.</small>
          {ranges.map((range,i)=><div key={i} className="cl-buttons">
            <Button onClick={()=>select(range)}>Clip {i+1} · {range.start.toFixed(2)}s – {range.end.toFixed(2)}s</Button>
            <Button disabled={!valid} onClick={()=>edit({ranges:ranges.map((r,j)=>i===j?{start,end}:r)})}>Update clip {i+1}</Button>
            <Button onClick={()=>edit({ranges:ranges.filter((_,j)=>i!==j)})}>Remove clip {i+1}</Button>
          </div>)}
          <Button onClick={()=>void render(ranges)}>Export batch</Button>
        </>}
        <h2>Captions and suggestions</h2>
        <small>Automatic transcription needs a speech model, about 50 MB on first use. Your video stays in this browser.</small>
        <TranscribeButton media={media} onCues={addCaptions}/>
        <label className="mg-field">Import timed captions
          <input type="file" accept=".srt,.vtt" onChange={e=>{
            const item = e.target.files?.[0];
            e.target.value='';
            if (item) void upload(item);
          }}/>
        </label>
        {picks.length>0 && <div className="cl-buttons">{picks.map(p=>
          <Button key={p.start} onClick={()=>select(p)}>{p.start.toFixed(1)}s · {p.text.slice(0,48)}</Button>)}</div>}
        {cues.length>0 && <div className="cl-transcript">{cues.map((cue,i)=>
          <div key={i} className="cl-line">
            <Button onClick={()=>seek(cue.start)}>{cue.start.toFixed(2)}s</Button>
            <div className="md-box"><input type="text" aria-label={'Caption '+(i+1)} value={cue.text}
              onChange={e=>edit({cues:cues.map((c,j)=>j===i?{...c,text:e.target.value}:c)})}/></div>
          </div>)}</div>}
      </section>}
    </fieldset>
    {reader.busy && <div role="status">Opening… <Button onClick={reader.cancel}>Cancel</Button></div>}
    {reader.error && <Notice tone="danger">{reader.error}</Notice>}
    {job.busy && <div className="mg-status"><progress max={1} value={progress}/><Button onClick={job.cancel}>Cancel</Button></div>}
    {job.error && <Notice tone="danger">{job.error}</Notice>}
    {results.map((blob,i)=><Output key={i} blob={blob} title={'Clip '+(i+1)}/>)}
  </AppPage>;
}
