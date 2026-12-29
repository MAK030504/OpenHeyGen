import { Link, WandSparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { CloudUp } from '../../shell/icons.tsx';
import { inspect, useUrl, type Media } from '../common/files.tsx';
import { Example, useVideoInput } from '../common/media-draft.tsx';
import { OpenEdit, useEdits } from '../common/edits.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { captionColors, paintCaptions } from './segments.ts';
import { frame, lengths, limit, minimum, shapes, styles } from './clip.ts';
import { focusAt, initialClips, phrases, type Word } from './takes.ts';
import { EditClips } from './edit.tsx';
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

const ideas = ['surprise', 'laugh', 'secret', 'lesson', 'why'];
type Draft = {media:Media; settings:typeof initialClips; position:number};

export default function ClippingScreen() {
  const [media,setMedia] = useState<Media>();
  const edits = useEdits(initialClips);
  const {length, shape, notes, start, end, words, removed} = edits.value;
  const style = styles.indexOf(edits.value.style);
  const max = limit(length);
  const total = media?.seconds ?? 0;
  const [now,at] = useState(0);
  const {width,height,position} = frame({shape,media,crop:focusAt(edits.value,now)});
  const {patch} = edits;
  const [link,setLink] = useState('');
  const [locked,lock] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if (!matchMedia('(min-width: 800px) and (hover: hover)').matches) return;
    const timer = setTimeout(()=>field.current?.focus({preventScroll:true}));
    return ()=>clearTimeout(timer);
  },[]);
  const open = (media:Media, words:Word[]=[]) => {
    setMedia(media);
    edits.reset({...initialClips, length, shape, notes, words, end:Math.min(media.seconds,max),
      style:words.length && !style ? styles[1]! : edits.value.style});
    at(0);
    setLink('');
  };
  const restore = async (draft:Draft)=>{
    setMedia(await inspect(draft.media.blob,draft.media.name));
    edits.reset({...initialClips,...draft.settings});
    at(draft.position);
    setLink('');
  };
  const file = useVideoInput(open);
  const url = useUrl(media?.blob);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const previewing = useRef(false);
  const reader = useTask();
  const busy = locked || reader.busy;
  const seek = (seconds:number) => {
    if (video.current) video.current.currentTime = seconds;
    at(seconds);
  };
  const cues = useMemo(()=>phrases(words,removed),[words,removed]);
  useEffect(()=>{
    const ctx = overlay.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0,0,width,height);
    paintCaptions(cues,style,0)(ctx,now);
  },[now,width,height,style,cues,url]);
  useEffect(()=>{
    previewing.current=false;
  },[media,edits.value]);
  const preview = () => reader.run(async()=>{
    const source = video.current;
    if (!source) return;
    seek(start);
    previewing.current=true;
    await source.play();
  });
  useEffect(()=>{
    const source = video.current;
    if (!source) return;
    let id = 0;
    const advance=()=>{
      if (!previewing.current) return;
      const time=source.currentTime;
      const cut=words.find((w,i)=>removed.has(i) && w.start<=time && time<w.end);
      if (time>=end || (cut && cut.end>=end)) {
        source.pause();
        source.currentTime=end;
        at(end);
        return;
      }
      if (cut) source.currentTime=cut.end;
      at(source.currentTime);
      id=requestAnimationFrame(advance);
    };
    source.addEventListener('play',advance);
    return ()=>{cancelAnimationFrame(id);source.removeEventListener('play',advance);};
  },[url,words,removed,end]);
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
  return <AppPage title="AI Clipping" className="md">
    <p className="md-sub">Choose a moment, frame the shot and export short clips with optional captions.</p>
    {!media && <OpenEdit<Draft> id="clipping" load={restore} disabled={busy}/>}
    <fieldset className="cl-controls" disabled={busy}>
      <div className="cl">
        <section className="cl-video" aria-label="Your video" {...(!busy && file.drop)}>
          {file.input}
          <div className="cl-drop">
            {media ? <>
              <div className="cl-film" style={{aspectRatio:width/height,width:'min(100%, '+(295*width/height)+'px)'}}>
                <video ref={video} src={url || undefined} controls playsInline
                  style={{objectPosition:position.x*100+'% '+position.y*100+'%'}}
                  onLoadedMetadata={()=>seek(now)}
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
                <button className="md-btn" onClick={()=>setMedia(undefined)}>Replace</button>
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
            <input ref={field} type="url" aria-label="Link to a video" placeholder="Paste a direct video link"
              onKeyDown={e=>{if(e.key==='Enter')void fetchClip();}} value={link} onChange={e=>setLink(e.target.value)}/>
          </div>
          {link && <button className="md-btn" onClick={()=>void fetchClip()}>Load video link</button>}
        </section>
        <section className="cl-set" aria-label="Your clips">
          <div className="cl-row">
            <div><h2>Target length</h2><Drop label="Clip duration" value={length} options={lengths}
              onChange={length=>patch({length,end:Math.min(total,start+limit(length))})}/></div>
            <div><h2>Output format</h2><Switch label="Output Format" value={shape} onChange={shape=>patch({shape})}
              options={shapes.map(value=>({value}))}/></div>
          </div>
          <h2>Caption style</h2>
          <div className="cl-styles" role="group" aria-label="Caption Style">{styles.map((name,i)=>
            <button key={name} type="button" aria-pressed={i===style} onClick={()=>patch({style:name})}>
              {i ? <Sample style={i}/> : <span className="cl-none"><X size={20} aria-hidden="true"/></span>}{name}
            </button>)}
          </div>
          <div className="cl-more">
            <label className="md-label" htmlFor="cl-notes">Find moments by keyword</label>
            <button type="button" onClick={()=>patch({notes:ideas[(ideas.indexOf(notes)+1)%ideas.length]!})}>
              <WandSparkles size={16} aria-hidden="true"/>Surprise me
            </button>
          </div>
          <div className="md-box"><textarea id="cl-notes" placeholder="For example, waves or fresh air"
            value={notes} onChange={e=>patch({notes:e.target.value})}/></div>
          <p className="mg-hint">Transcribe or add subtitles for suggestions based on keywords, length and punctuation.</p>
        </section>
      </div>
    </fieldset>
    {reader.busy && <div role="status">Opening… <Button onClick={reader.cancel}>Cancel</Button></div>}
    {reader.error && <Notice tone="danger">{reader.error}</Notice>}
    {media && <EditClips lock={lock} disabled={reader.busy} media={media} max={max} minimum={minimum(length)}
      position={now} edits={edits} style={style} seek={seek} preview={()=>void preview()} pause={()=>video.current?.pause()}/>}
  </AppPage>;
}
