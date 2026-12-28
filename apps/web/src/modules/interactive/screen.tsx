/** A video that stops at a question. What you type shows up in the picture at once. The original is closed to guests, so this follows the pattern of the other apps. */
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { CloudUp } from '../../shell/icons.tsx';
import {useApp,useCollection} from '../../services.tsx';
import {useTask} from '../../pages/common/use-task.ts';
import {useFile,useUrl} from '../common/files.tsx';
import {exportPlayer,type Choice} from './export.ts';
import { Drop } from '../common/float.tsx';
import { Note, Pic, Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './interactive.css';

const GOALS = ['Next part', 'Another video', 'A web page', 'End of the video']; const MOST = 4; const WHEN = ['At the start', 'In the middle', 'At the end'];


export default function InteractiveScreen() {
  const [ask, setAsk] = useState('What would you like to see next?'); const [when, setWhen] = useState(WHEN[2]!); const [side, setSide] = useState('Bottom'); const [list, setList] = useState<Choice[]>([{ id: 1, text: 'Show me the basics', goal: GOALS[0]! }, { id: 2, text: 'Take me to the details', goal: GOALS[1]! }]);
  const file=useFile(),task=useTask(),{store}=useApp(),assets=useCollection('assets')?.filter(a=>a.kind==='video')??[];
  const [player,setPlayer]=useState<Blob>();const url=useUrl(player);
  const create=()=>task.run(async()=>{if(!file.media)throw Error('Choose your main video first.');setPlayer(await exportPlayer(file.media.blob,file.media.seconds,ask,side,WHEN.indexOf(when),list,async id=>(await store.assets.get(id))?.blob))});
  const change = (id: number, part: Partial<Choice>) => setList(list.map((c) => (c.id === id ? { ...c, ...part } : c)));
  return <AppPage title="Interactive Video" className="md"><p className="md-sub">Add buttons to a video, so that people choose what they see next.</p>
    <div className="iv">
      <section className="iv-video" aria-label="Preview"><div className="iv-screen" data-side={side.toLowerCase()}>{file.media?<video muted src={file.url} style={{width:"100%",height:"100%"}}/>:<Pic of="maker" at="50% 30%" />}<div><b>{ask || 'Your question'}</b><p>{list.map((c) => <span key={c.id}>{c.text || 'Button'}</span>)}</p></div></div>
        <div className="iv-time" aria-hidden="true"><i data-at={WHEN.indexOf(when)} /></div><p className="iv-when">The question appears {when.toLowerCase()} of the video.</p>
        <div className="iv-add"><h2>Your video</h2><p>File type: MP4, MOV, WEBM, or a video you made here</p>{file.input}<button onClick={file.choose} className="md-dark"><CloudUp size={16} aria-hidden="true" />{file.media?'Change video':'Choose a video'}</button><button className="md-btn" onClick={file.library}>Library</button></div></section>
      <section className="iv-set" aria-label="Question and buttons">
        <label className="md-label" htmlFor="iv-ask">Question</label><div className="md-box"><input id="iv-ask" type="text" value={ask} maxLength={80} onChange={(e) => setAsk(e.target.value)} /></div>
        <h2>Show it</h2><Switch label="Show it" value={when} onChange={setWhen} options={WHEN.map((value) => ({ value }))} />
        <h2>Place of the buttons</h2><Switch label="Place of the buttons" value={side} onChange={setSide} options={['Bottom', 'Side'].map((value) => ({ value }))} />
        <h2>Buttons</h2><ul>{list.map((c, i) => <li key={c.id}><div className="md-box"><input type="text" aria-label={`Text of button ${i + 1}`} placeholder="Text on the button" maxLength={40} value={c.text} onChange={(e) => change(c.id, { text: e.target.value })} /></div><Drop label={`Button ${i + 1} leads to`} value={c.goal} options={GOALS} onChange={(goal) => change(c.id, { goal })} /><button type="button" className="md-btn md-round" aria-label={`Remove button ${i + 1}`} disabled={list.length === 1} onClick={() => setList(list.filter((o) => o.id !== c.id))}><Trash2 size={16} aria-hidden="true" /></button>
        {c.goal==='A web page'?<input style={{gridColumn:'1 / -1'}} className="input" aria-label="Destination URL" type="url" placeholder="https://" value={c.address??''} onChange={e=>change(c.id,{address:e.target.value})}/>:c.goal==='Next part'?<label style={{gridColumn:'1 / -1'}}>Jump to second <input type="number" min={0} step=".1" className="input" value={c.time??0} onChange={e=>change(c.id,{time:Number(e.target.value)})}/></label>:c.goal==='Another video'?<select style={{gridColumn:'1 / -1'}} className="input" aria-label="Next video" value={c.assetId??''} onChange={e=>change(c.id,{assetId:e.target.value})}><option value="">Choose a library video</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>:null}</li>)}</ul>
        <div className="iv-foot"><button type="button" className="md-btn" disabled={list.length === MOST} onClick={() => setList([...list, { id: Math.max(...list.map((c) => c.id)) + 1, text: '', goal: GOALS[0]! }])}><Plus size={14} aria-hidden="true" />Add a button</button><button disabled={task.busy} onClick={()=>void create()} className="md-dark">Create Interactive Video</button></div>
      </section>
    </div>
    {task.error?<p role="alert">{task.error}</p>:null}{url?<article className="mg-result"><h2>Last created player</h2><iframe sandbox="allow-scripts allow-popups" title="Interactive player" src={url} style={{width:'100%',height:480,border:0}}/><a className="md-dark" download="interactive.html" href={url}>Download standalone HTML</a></article>:null}
  </AppPage>;
}
