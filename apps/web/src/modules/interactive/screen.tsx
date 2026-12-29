import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import useUndo from 'use-undo';
import { get, set, del } from 'idb-keyval';
import { bindChoices } from './control.js';
import { CloudUp } from '../../shell/icons.tsx';
import {useApp,useCollection} from '../../services.tsx';
import {useTask} from '../../pages/common/use-task.ts';
import {useFile,useUrl,type Media} from '../common/files.tsx';
import {preparePlayer,playerFile,type Player,type Choice} from './export.ts';
import { Drop } from '../common/float.tsx';
import { Pic, Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './interactive.css';

const GOALS = ['Next part', 'Another video', 'A web page', 'End of the video']; const MOST = 4; const WHEN = ['At the start', 'In the middle', 'At the end'];


interface Draft { ask:string; when:string; side:string; list:Choice[]; media?:Media }
const draftKey = 'viewer-choices/v1';
const example: Draft = { ask:'What would you like to see next?', when:WHEN[2]!, side:'Bottom',
  list:[{id:1, text:'Watch again', goal:GOALS[0]!, time:0}, {id:2, text:'Finish', goal:GOALS[3]!}] };

function Preview({player, file}:{player:Player;file:Blob}) {
  const root=useRef<HTMLDivElement>(null);
  const url=useUrl(file);
  useEffect(()=>bindChoices(root.current!,player),[player]);
  return <article className="mg-result">
    <h2>Test your player</h2>
    <div ref={root} className="iv-player">
      <video controls playsInline tabIndex={0} />
      <section hidden/>
      <button data-restart className="md-btn">Restart</button>
      <p role="alert"/>
    </div>
    {url && <a className="md-dark" download="interactive.html" href={url}>Download standalone HTML</a>}
  </article>;
}

export default function InteractiveScreen() {
  const [{present:draft},{set:edit,reset,canUndo,canRedo,undo,redo}] = useUndo<Draft>(example);
  const {ask,when,side,list,media} = draft;
  const [loaded,ready]=useState(false);
  const [saved,mark]=useState<Draft>();
  const [message,report]=useState('');
  const file=useFile(),task=useTask(),{store}=useApp(),assets=useCollection('assets')?.filter(a=>a.kind==='video')??[];
  const src = useUrl(media?.blob);
  const [result,show]=useState<{draft:Draft; player:Player; file:Blob}>();
  const onFile = useRef<Media | undefined>(undefined);
  useEffect(()=>{
    let active=true;
    void get<Draft>(draftKey).then(row=>{
      if (active && row) {reset(row); mark(row);}
    }).catch(()=>{if(active)report('The draft could not open. Allow site data and reload to try again.');})
      .finally(()=>{if(active)ready(true);});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(file.media && file.media !== onFile.current) {
      onFile.current=file.media;
      edit({...draft,media:file.media});
    }
  },[file.media, draft, edit]);
  const save = () => task.run(async()=>{
    await set(draftKey,draft).catch(()=>{throw Error('Could not save. Free some storage or try a smaller file.');});
    mark(draft);
    report('');
  });
  const discard = () => task.run(async()=>{
    if (!confirm('Remove the saved choices and start a new draft? Your library files will stay in place.')) return;
    await del(draftKey);
    reset(example); file.reset(); onFile.current=undefined; show(undefined); mark(undefined); report('');
  });
  const create=()=>task.run(async({signal})=>{
    if(!media)throw Error('Choose your main video first.');
    const player=await preparePlayer(media.blob,media.seconds,ask,side,WHEN.indexOf(when),list,async id=>(await store.assets.get(id))?.blob);
    signal.throwIfAborted();
    show({draft,player,file:playerFile(player)});
  });
  const setList = (list:Choice[]) => edit({...draft,list});
  const change = (id:number,part:Partial<Choice>) => setList(list.map(c=>c.id===id?{...c,...part}:c));
  if (!loaded) return <p role="status">Opening your draft…</p>;
  return <AppPage title="Viewer choices" className="md"><p className="md-sub">Add buttons to a video, so that people choose what they see next.</p>
    <div className="pg-row iv-toolbar">
      <button className="md-btn" onClick={undo} disabled={!canUndo}>Undo</button>
      <button className="md-btn" onClick={redo} disabled={!canRedo}>Redo</button>
      <button className="md-btn" onClick={()=>void save()} disabled={task.busy || saved===draft}>Save draft</button>
      <button className="md-btn" onClick={()=>void discard()} disabled={task.busy}>New draft</button>
      <span role="status">{message || (saved===draft ? 'Saved in this browser' : 'Save to keep one draft in this browser.')}</span>
    </div>
    <div className="iv">
      <section className="iv-video" aria-label="Preview"><div className="iv-screen" data-side={side.toLowerCase()}>{media?<video muted playsInline src={src} style={{width:"100%",height:"100%"}}/>:<Pic of="maker" at="50% 30%" />}<div><b>{ask || 'Your question'}</b><p>{list.map((c) => <span key={c.id}>{c.text || 'Button'}</span>)}</p></div></div>
        <div className="iv-time" aria-hidden="true"><i data-at={WHEN.indexOf(when)} /></div><p className="iv-when">The question appears {when.toLowerCase()} of the video.</p>
        <div className="iv-add"><h2>Your video</h2><p>{media?.name ?? 'Choose an MP4, MOV or WebM. The example will replay it or finish.'} Up to 100 MB including linked videos.</p>{file.input}<button onClick={file.choose} className="md-dark"><CloudUp size={16} aria-hidden="true" />{media?'Change video':'Choose a video'}</button><button className="md-btn" onClick={file.library}>Library</button></div></section>
      <section className="iv-set" aria-label="Question and buttons">
        <label className="md-label" htmlFor="iv-ask">Question</label><div className="md-box"><input id="iv-ask" type="text" value={ask} maxLength={80} onChange={(e) => edit({...draft,ask:e.target.value})} /></div>
        <h2>Show it</h2><Switch label="Show it" value={when} onChange={when=>edit({...draft,when})} options={WHEN.map((value) => ({ value }))} />
        <h2>Place of the buttons</h2><Switch label="Place of the buttons" value={side} onChange={side=>edit({...draft,side})} options={['Bottom', 'Side'].map((value) => ({ value }))} />
        <h2>Buttons</h2><ul>{list.map((c, i) => <li key={c.id}><div className="md-box"><input type="text" aria-label={`Text of button ${i + 1}`} placeholder="Text on the button" maxLength={40} value={c.text} onChange={(e) => change(c.id, { text: e.target.value })} /></div><Drop label={`Button ${i + 1} leads to`} value={c.goal} options={GOALS} onChange={(goal) => change(c.id, { goal })} /><button type="button" className="md-btn md-round" aria-label={`Remove button ${i + 1}`} disabled={list.length === 1} onClick={() => setList(list.filter((o) => o.id !== c.id))}><Trash2 size={16} aria-hidden="true" /></button>
        {c.goal==='A web page'?<input style={{gridColumn:'1 / -1'}} className="input" aria-label="Destination URL" type="url" placeholder="https://" value={c.address??''} onChange={e=>change(c.id,{address:e.target.value})}/>:c.goal==='Next part'?<label style={{gridColumn:'1 / -1'}}>Jump to second <input type="number" min={0} step=".1" className="input" value={c.time??0} onChange={e=>change(c.id,{time:Number(e.target.value)})}/></label>:c.goal==='Another video'?<select style={{gridColumn:'1 / -1'}} className="input" aria-label="Next video" value={c.assetId??''} onChange={e=>change(c.id,{assetId:e.target.value})}><option value="">Choose a library video</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>:null}</li>)}</ul>
        <div className="iv-foot"><button type="button" className="md-btn" disabled={list.length === MOST} onClick={() => setList([...list, { id: Math.max(...list.map((c) => c.id)) + 1, text: '', goal: GOALS[0]! }])}><Plus size={14} aria-hidden="true" />Add a button</button><button disabled={task.busy} onClick={()=>void create()} className="md-dark">Create player</button></div>
      </section>
    </div>
    {task.error?<p role="alert">{task.error}</p>:null}{result?.draft===draft && <Preview player={result.player} file={result.file}/>}
  </AppPage>;
}
