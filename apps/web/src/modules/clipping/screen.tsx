import { Link, WandSparkles, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { CloudUp } from '../../shell/icons.tsx';
import { inspect, useUrl, type Media } from '../common/files.tsx';
import { Example, useVideoInput } from '../common/media-draft.tsx';
import { OpenEdit, useEdits } from '../common/edits.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { RATE } from '../../pages/cleanup/speech.ts';
import { captionColors, paintCaptions } from './segments.ts';
import { frame, lengths, limit, minimum, shapes, styles } from './clip.ts';
import { focusAt, initialClips, shotCaptions, shotTimeline, type ClipPreview, type Word } from './takes.ts';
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

type Draft = {media:Media; settings:typeof initialClips; position:number} & Partial<ClipPreview>;
const defaultPlayer: ClipPreview = {position:0,volume:1,muted:false,rate:1};

export default function ClippingScreen() {
  const history = useEdits<{media?:Media; settings:typeof initialClips}>({settings:initialClips});
  const [choosing,choose] = useState(false);
  const media = choosing ? undefined : history.value.media;
  const edits = {
    ...history, value:history.value.settings,
    patch:(fields:Partial<typeof initialClips>,key?:string)=>history.patch({settings:{...history.value.settings,...fields}},key),
  };
  const {length, shape, notes, start, end, words, removed} = edits.value;
  const keywords = useMemo(()=>[...new Set(words.flatMap((word,i)=>
    removed.has(i) ? [] : word.text.match(/[\p{L}\p{N}]{3,}/gu) ?? []))],[words,removed]);
  const style = styles.indexOf(edits.value.style);
  const max = limit(length);
  const total = media?.seconds ?? 0;
  const [player,setPlayer] = useState(defaultPlayer);
  const now = player.position;
  const [playheads] = useState(()=>new WeakMap<Media,ClipPreview>());
  useLayoutEffect(()=>{
    if (media) setPlayer(playheads.get(media) ?? defaultPlayer);
  },[media,playheads]);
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
  const select = (media:Media,settings:typeof initialClips,preview=defaultPlayer) => {
    if (history.value.media) history.patch({media,settings});
    else history.reset({media,settings});
    playheads.set(media,preview);
    choose(false);
    setLink('');
  };
  const open = (media:Media, words:Word[]=[]) => {
    select(media,{...initialClips, length, shape, notes, words, end:Math.min(media.seconds,max),
      style:words.length && !style ? styles[1]! : edits.value.style});
  };
  const restore = async (draft:Draft)=>{
    const media = await inspect(draft.media.blob,draft.media.name);
    if (draft.media.assetId) media.assetId = draft.media.assetId;
    const position = Math.max(0,Math.min(draft.position || 0,media.seconds));
    select(media,{...initialClips,...draft.settings},{
      position,volume:draft.volume ?? 1, muted:draft.muted ?? false, rate:draft.rate ?? 1,
      wordsScroll:draft.wordsScroll, transcriptScroll:draft.transcriptScroll,
    });
  };
  const file = useVideoInput(open);
  const url = useUrl(media?.blob);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const previewing = useRef<number | undefined>(undefined);
  const reader = useTask();
  const busy = locked || reader.busy;
  const readPlayer = (): ClipPreview => {
    const el = video.current;
    if (!el?.readyState) return player;
    return {...player,position:el.currentTime,volume:el.volume,muted:el.muted,rate:el.playbackRate};
  };
  const remember = (seconds:number) => {
    const el = video.current;
    if (!media || !el?.readyState) return;
    const next = {...playheads.get(media),position:seconds,volume:el.volume,muted:el.muted,rate:el.playbackRate};
    playheads.set(media,next);
    setPlayer(next);
  };
  const seek = (seconds:number) => {
    if (video.current) video.current.currentTime = seconds;
    remember(seconds);
  };
  const cues = useMemo(()=>shotCaptions({words,removed,start,end}),[words,removed,start,end]);
  useEffect(()=>{
    const ctx = overlay.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0,0,width,height);
    paintCaptions(cues,style,0)(ctx,now);
  },[now,width,height,style,cues,url]);
  const stopPreview = () => {
    if (previewing.current === undefined) return;
    cancelAnimationFrame(previewing.current);
    previewing.current = undefined;
    video.current?.pause();
  };
  useEffect(()=>stopPreview,[media,edits.value]);
  const preview = () => reader.run(async({signal})=>{
    const source = video.current;
    if (!source || !media) return;
    stopPreview();
    const spans = shotTimeline(edits.value,media.seconds).spans.map(({from,until})=>
      ({from:start+from/RATE,until:start+until/RATE}));
    seek(spans[0]!.from);
    await source.play();
    if (signal.aborted) { source.pause(); return; }
    const advance=()=>{
      if (source.paused) return;
      const time=source.currentTime;
      const span=spans.find(s=>time<s.until);
      if (!span) {
        stopPreview();
        seek(end);
        return;
      }
      if (time<span.from && !source.seeking) seek(span.from);
      else remember(time);
      previewing.current=requestAnimationFrame(advance);
    };
    previewing.current=requestAnimationFrame(advance);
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
  return <AppPage title="AI Clipping" className="md">
    <p className="md-sub">Choose a moment, frame the shot and export short clips with optional captions.</p>
    {!media && <OpenEdit<Draft> id="clipping" load={restore} disabled={busy}/>}
    <fieldset className="cl-controls" disabled={busy} onBlurCapture={edits.finishGesture} onPointerUp={edits.finishGesture}>
      <div className="cl">
        <section className="cl-video" aria-label="Your video" {...(!busy && file.drop)}>
          {file.input}
          <div className="cl-drop">
            {media ? <>
              <div className="cl-film" style={{aspectRatio:width/height,width:'min(100%, '+(295*width/height)+'px)'}}>
                <video key={url} ref={video} src={url || undefined} controls playsInline
                  style={{objectPosition:position.x*100+'% '+position.y*100+'%'}}
                  onLoadedMetadata={e=>{
                    const saved = playheads.get(media) ?? defaultPlayer;
                    e.currentTarget.muted=saved.muted;
                    e.currentTarget.volume=saved.volume;
                    e.currentTarget.playbackRate=saved.rate;
                    seek(saved.position);
                  }}
                  onVolumeChange={e=>remember(e.currentTarget.currentTime)}
                  onRateChange={e=>remember(e.currentTarget.currentTime)}
                  onPause={e=>{stopPreview();remember(e.currentTarget.currentTime);}}
                  onSeeked={e=>remember(e.currentTarget.currentTime)}
                  onTimeUpdate={e=>remember(e.currentTarget.currentTime)}/>
                <canvas ref={overlay} width={width} height={height} aria-hidden="true"/>
              </div>
              <small>{media.name} · {total.toFixed(2)}s</small>
              <div className="cl-buttons">
                <button className="md-btn" onClick={()=>{playheads.set(media,readPlayer());choose(true);}}>Replace</button>
                <button className="md-btn" onClick={file.library}>Library</button>
              </div>
            </> : <>
              <i aria-hidden="true"><CloudUp size={22}/></i>
              <h2>Drop a recording here</h2>
              <p>MP4, MOV or WebM, up to 512 MB and two hours.</p>
              <button onClick={file.choose} className="md-dark">Browse local files</button>
              <button className="md-btn" onClick={file.library}>Library</button>
              {choosing && <button className="md-btn" onClick={()=>choose(false)}>Keep current video</button>}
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
        <fieldset className="cl-set cl-controls" aria-label="Your clips" disabled={choosing}>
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
            {!!keywords.length && <button type="button" disabled={keywords.length===1 && keywords[0]===notes} onClick={()=>{
              const options=keywords.filter(word=>word!==notes);
              patch({notes:options[Math.floor(Math.random()*options.length)]!});
            }}><WandSparkles size={16} aria-hidden="true"/>Surprise me</button>}
          </div>
          <div className="md-box"><textarea id="cl-notes" placeholder="For example, waves or fresh air"
            value={notes} onChange={e=>patch({notes:e.target.value},'notes')}/></div>
          <p className="mg-hint">Transcribe or add subtitles for suggestions based on keywords, length and punctuation.</p>
        </fieldset>
      </div>
    </fieldset>
    {reader.busy && <div role="status">Opening… <Button onClick={reader.cancel}>Cancel</Button></div>}
    {reader.error && <Notice tone="danger">{reader.error}</Notice>}
    {media && <EditClips lock={lock} disabled={busy || !url} media={media} max={max} minimum={minimum(length)}
      player={player} readPlayer={readPlayer} edits={edits} style={style} seek={seek}
      preview={()=>void preview()} pause={()=>video.current?.pause()}/>}
  </AppPage>;
}
