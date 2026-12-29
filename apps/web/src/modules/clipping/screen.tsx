/** The long video on the left, how the short clips should come out on the right. */
import { Link, WandSparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CloudUp } from '../../shell/icons.tsx';
import {useFile,useRender} from '../common/files.tsx';
import {convert} from '../common/convert.ts';
import {useTask} from '../../pages/common/use-task.ts';
import {captions,highlights,paintCaptions,type Cue} from './segments.ts';
import {TranscribeButton} from '../../pages/common/transcribe-button.tsx';
import { Drop } from '../common/float.tsx';
import { Note, Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './clipping.css';

const LENGTHS = ['Auto (0–3 min)', 'Under 30s', '30s – 60s', '1 – 3 min', '3+ min'];
const STYLES = [['None', ''], ['Subtle Gray', 'gray'], ['Shadow Mint', 'mint'], ['Subtle Cyan', 'cyan'], ['Stamp Red', 'red'], ['Retro Gold', 'gold']] as const;
const IDEAS = ['Pick the moments where people laugh', 'Keep every question together with its answer', 'Start each clip with the strongest sentence', 'Leave out the parts where nobody speaks'];

export default function ClippingScreen() {
  const [link, setLink] = useState(''); const [length, setLength] = useState(LENGTHS[0]!); const [shape, setShape] = useState('9:16 Vertical'); const [style, setStyle] = useState<string>('None'); const [notes, setNotes] = useState('');
  const field = useRef<HTMLInputElement>(null); const f=useFile(),job=useRender(),reader=useTask();
 const [start,setStart]=useState(0),[end,setEnd]=useState(0),[cues,setCues]=useState<Cue[]>([]);
 const max=[60,29,60,180,300][LENGTHS.indexOf(length)]??60;
 const total=f.media?.seconds??0;
 useEffect(()=>{setStart(0);setEnd(Math.min(total,max))},[total,max]);
 const picks=highlights(cues,notes,total,max);
 useEffect(()=>{setCues([])},[f.media]);
 const render=()=>job.render(async(signal,tick)=>{
   if(!(start>=0&&end>start&&end<=total+.001))throw Error('Choose an interval inside this video.');
   if(style!=='None'&&!cues.length)throw Error('Add SRT or WebVTT captions or select None.');
   const width=shape.startsWith('9')?720:shape.startsWith('1:1')?720:1280;
   const height=shape.startsWith('9')?1280:720;
   return convert(f.media!,{width,height,start,end,paint:paintCaptions(cues,STYLES.findIndex(x=>x[0]===style),start)},signal,tick)
 });
 const fetchClip=()=>reader.run(async({signal})=>{
 const url=new URL(link);if(url.protocol!=='https:')throw Error('Use an HTTPS video address.');
 const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(!response.ok||Number(response.headers.get('content-length'))>512*1024**2)throw Error('No readable video under 512 MB at this address.');
 await f.load(await response.blob(),url.hostname);
 });
  const surprise = () => setNotes((old) => { const own = old.trim(); const at = IDEAS.indexOf(own); return !own || at >= 0 ? IDEAS[(at + 1) % IDEAS.length]! : `${own}\n${IDEAS.find((i) => !own.includes(i)) ?? ''}`.trim(); });
  // The frame moves the focus to the page first. On a phone the keyboard would cover half of it.
  useEffect(() => { if (!matchMedia('(min-width: 800px) and (hover: hover)').matches) return; const t = setTimeout(() => field.current?.focus({ preventScroll: true })); return () => clearTimeout(t); }, []);
  return <AppPage title="AI Clipping" className="md"><p className="md-sub">Cut one long recording into several short clips that are ready to post.</p>
    <div className="cl">
      <section className="cl-video" aria-label="Your video" {...f.drop}>{f.input}<div className="cl-drop">{f.media?<><video className="mg-preview" src={f.url} controls/><button className="md-btn" onClick={()=>{f.reset();setCues([])}}>Replace</button></>:<><i aria-hidden="true"><CloudUp size={22} /></i><h2>Drop the long recording right here</h2><p>An interview, a lesson, a stream or a long talk</p><button onClick={f.choose} className="md-dark">Browse local files</button><button className="md-btn" onClick={f.library}>Library</button></>}</div>
        <p className="cl-or">Or</p><div className="md-box cl-link"><Link size={16} aria-hidden="true" /><input ref={field} type="url" aria-label="Link to a video" placeholder="Paste the link to a video of your own" onKeyDown={e=>{if(e.key==="Enter")void fetchClip()}} value={link} onChange={(e) => setLink(e.target.value)} /></div></section>
      <section className="cl-set" aria-label="Your clips">
        <div className="cl-row"><div><h2>Clip duration</h2><Drop label="Clip duration" value={length} options={LENGTHS} onChange={setLength} /></div><div><h2>Output Format</h2><Switch label="Output Format" value={shape} onChange={setShape} options={['9:16 Vertical', '16:9 Landscape', '1:1 Square'].map((value) => ({ value }))} /></div></div>
        <h2>Caption Style</h2><div className="cl-styles" role="group" aria-label="Caption Style">{STYLES.map(([name, look]) => <button key={name} type="button" aria-pressed={name === style} onClick={() => setStyle(name)}>{look ? <span className="cl-sample" data-look={look} aria-hidden="true"><span><b>Tell</b> it in your<br />own words</span></span> : <span className="cl-none"><X size={20} aria-hidden="true" /></span>}{name}</button>)}</div>
        <div className="cl-more"><label className="md-label" htmlFor="cl-notes">Additional instructions</label><button type="button" onClick={surprise}><WandSparkles size={16} aria-hidden="true" />Surprise me</button></div>
        <div className="md-box"><textarea id="cl-notes" placeholder="For example: 'Keep the part where the cake falls'" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      </section>
    </div>
    {link?<button disabled={reader.busy} className="md-btn" onClick={()=>void fetchClip()}>Load video link</button>:null}
    {reader.error?<p role="alert">{reader.error}</p>:null}
    {f.media?<section className="mg-result">
    <TranscribeButton media={f.media} onCues={data=>{setCues(data);setStyle('Subtle Gray')}}/>
    <label className="mg-field">Add timed captions for keyword highlights and subtitles<input type="file" accept=".srt,.vtt" onChange={e=>{const file=e.target.files?.[0];if(file)void reader.run(async()=>{if(file.size>2000000)throw Error('Use subtitles under 2 MB.');const data=captions(await file.text());if(!data.length)throw Error('No timed subtitles found.');setCues(data)})}}/></label>
    {picks.map(p=><button className="btn" style={{whiteSpace:'normal',height:'auto'}} key={p.start} onClick={()=>{setStart(p.start);setEnd(p.end)}}>{Math.round(p.start)}s · {p.text.slice(0,48)}</button>)}
    <div className="pg-row"><label>Start (s)<input className="input" type="number" step=".1" min={0} value={start} onChange={e=>setStart(Number(e.target.value))}/></label><label>End (s)<input className="input" type="number" step=".1" value={end} onChange={e=>setEnd(Number(e.target.value))}/></label><button className="md-dark" disabled={job.busy} onClick={()=>void render()}>Export clip</button></div></section>:null}{job.status}
    <p className="mg-hint">Transcribe locally or import subtitles to see suggested clips. Highlights use cue length, punctuation and words from the instructions. Select a moment to adjust it before export.</p>
  </AppPage>;
}
