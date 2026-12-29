import { ExampleFile } from '../common/example-file.tsx';
/** The long video on the left, how the short clips should come out on the right. */
import { Link, WandSparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CloudUp } from '../../shell/icons.tsx';
import {OpenEdit,useEdits} from '../common/edits.tsx';
import {focusAt,initialClips} from './takes.ts';
import {useFile,type Media} from '../common/files.tsx';
import {EditClips} from './edit.tsx';
import {useTask} from '../../pages/common/use-task.ts';
import { Drop } from '../common/float.tsx';
import { Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './clipping.css';

const LENGTHS = ['Auto (0–3 min)', 'Under 30s', '30s – 60s', '1 – 3 min', '3+ min'];
const STYLES = [['None', ''], ['Subtle Gray', 'gray'], ['Shadow Mint', 'mint'], ['Subtle Cyan', 'cyan'], ['Stamp Red', 'red'], ['Retro Gold', 'gold']] as const;
const IDEAS = ['surprise', 'laugh', 'secret', 'lesson', 'why'];
type Draft = {media:Media; settings:typeof initialClips; position:number};
const maximum=(length:string)=>[180,29,60,180,300][LENGTHS.indexOf(length)]??60;

export default function ClippingScreen() {
  const [locked,lock]=useState(false);
  const [link, setLink] = useState('');
  const edits=useEdits(initialClips);
  const {length,shape,style,notes}=edits.value;
  const {patch,reset}=edits;
  const [position,at]=useState(0);
  const recent=useRef<Draft|undefined>(undefined);
  const field = useRef<HTMLInputElement>(null); const f=useFile(),reader=useTask();
  const video=useRef<HTMLVideoElement>(null);
  const max=maximum(length);
  const minimum=[0,0,30,60,180][LENGTHS.indexOf(length)]??0;
  const focus=focusAt(edits.value,position)+'%';
  useEffect(()=>{
    if (!f.media) return;
    const saved=recent.current;
    if (saved && saved.media.blob===f.media.blob) {
      reset(saved.settings);at(saved.position);
    } else {
      reset({...initialClips,length,shape,style,notes,end:Math.min(f.media.seconds,max)});at(0);
    }
    recent.current=undefined;
  },[f.media,reset]);
  const restore=async(draft:Draft)=>{
    recent.current=draft;
    await f.load(draft.media.blob,draft.media.name);
  };
 const fetchClip=()=>reader.run(async({signal})=>{
 const url=new URL(link);if(url.protocol!=='https:')throw Error('Use an HTTPS video address.');
 const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(!response.ok||Number(response.headers.get('content-length'))>512*1024**2)throw Error('No readable video under 512 MB at this address.');
 await f.load(await response.blob(),url.hostname);
 });
  const surprise = () => patch({notes:IDEAS[(IDEAS.indexOf(notes) + 1) % IDEAS.length]!});
  // The frame moves the focus to the page first. On a phone the keyboard would cover half of it.
  useEffect(() => { if (!matchMedia('(min-width: 800px) and (hover: hover)').matches) return; const t = setTimeout(() => field.current?.focus({ preventScroll: true })); return () => clearTimeout(t); }, []);
  return <AppPage title="AI Clipping" className="md"><p className="md-sub">Cut one long recording into several short clips that are ready to post.</p>
    <div className="cl" inert={locked}>
      <section className="cl-video" aria-label="Your video" {...f.drop}>{f.input}<div className="cl-drop">{f.media?<><video ref={video} className="mg-preview" src={f.url} controls style={{objectFit:'cover',width:'auto',maxWidth:'100%',height:'190px',aspectRatio:shape.split(' ')[0]!.replace(':','/'),objectPosition:focus+' '+focus}}
        onLoadedMetadata={e=>{e.currentTarget.currentTime=position;}} onTimeUpdate={e=>at(e.currentTarget.currentTime)}/><button className="md-btn" onClick={f.reset}>Replace</button></>:<><i aria-hidden="true"><CloudUp size={22} /></i><h2>Drop the long recording right here</h2><p>An interview, a lesson, a stream or a long talk</p><button onClick={f.choose} className="md-dark">Browse local files</button><ExampleFile load={f.load}/><button className="md-btn" onClick={f.library}>Library</button></>}</div>
        <p className="cl-or">Or</p><div className="md-box cl-link"><Link size={16} aria-hidden="true" /><input ref={field} type="url" aria-label="Link to a video" placeholder="Paste the link to a video of your own" onKeyDown={e=>{if(e.key==="Enter")void fetchClip()}} value={link} onChange={(e) => setLink(e.target.value)} /></div></section>
      <section className="cl-set" aria-label="Your clips">
        <div className="cl-row"><div><h2>Clip duration</h2><Drop label="Clip duration" value={length} options={LENGTHS} onChange={length=>patch({length,start:0,end:Math.min(f.media?.seconds??0,maximum(length))})} /></div><div><h2>Output Format</h2><Switch label="Output Format" value={shape} onChange={shape=>patch({shape})} options={['9:16 Vertical', '16:9 Wide', '1:1 Square'].map((value) => ({ value }))} /></div></div>
        <h2>Caption Style</h2><div className="cl-styles" role="group" aria-label="Caption Style">{STYLES.map(([name, look]) => <button key={name} type="button" aria-pressed={name === style} onClick={() => patch({style:name})}>{look ? <span className="cl-sample" data-look={look} aria-hidden="true"><span><b>Tell</b> it in your<br />own words</span></span> : <span className="cl-none"><X size={20} aria-hidden="true" /></span>}{name}</button>)}</div>
        <div className="cl-more"><label className="md-label" htmlFor="cl-notes">Find moments by keyword</label><button type="button" onClick={surprise}><WandSparkles size={16} aria-hidden="true" />Surprise me</button></div>
        <div className="md-box"><textarea id="cl-notes" placeholder="Try “birthday cake”" value={notes} onChange={(e) => patch({notes:e.target.value})} /></div>
      </section>
    </div>
    {!f.media && <OpenEdit<Draft> id="clipping" load={restore}/>}
    {link?<button disabled={reader.busy||locked} className="md-btn" onClick={()=>void fetchClip()}>Load video link</button>:null}
    {reader.error?<p role="alert">{reader.error}</p>:null}
    {f.media && <EditClips lock={lock} media={f.media} max={max} minimum={minimum} position={position} edits={edits} style={STYLES.findIndex(([name])=>name===style)}
      seek={time=>{if (video.current) video.current.currentTime=time;}}/>}
    <p className="mg-hint">Transcribe locally or import subtitles to see suggested clips. Highlights use cue length, punctuation and your keywords. Select a moment to adjust it before export.</p>
  </AppPage>;
}
