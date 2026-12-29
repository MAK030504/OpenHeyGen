import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CloudUp } from '../../shell/icons.tsx';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { useToolDraft } from '../../pages/common/tool-draft.ts';
import { useUrl, type Media } from '../common/files.tsx';
import { DraftBar, Example, useVideoInput } from '../common/media-draft.tsx';
import { attachPlayer, preparePlayer, exportPlayer, questionTime, goals, timings, type Choice, type PlayerData } from './export.ts';
import { Drop } from '../common/float.tsx';
import { Pic, Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './interactive.css';

// A blob iframe would inherit the deployed page's restriction on inline scripts.
function Preview({data}:{data:PlayerData}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(()=>attachPlayer(root.current!,data),[data]);
  return <div ref={root} className="iv-player" aria-label="Interactive player">
    <video controls playsInline/>
    <section hidden aria-labelledby="iv-question"><h2 id="iv-question"/></section>
    <button data-restart="" className="md-btn">Restart</button>
    <p role="status"/>
  </div>;
}

interface Document {
  media?: Media;
  ask: string;
  when: string;
  second: number;
  side: string;
  list: Choice[];
}
const initial: Document = {
  ask: 'What would you like to see next?', when: timings[2]!, second: 0, side: 'Bottom',
  list: [{ id:1, text:'Watch again', goal:goals[0]!, time:0 }, { id:2, text:'Finish', goal:goals[3]! }],
};

export default function InteractiveScreen() {
  const draft = useToolDraft('viewer-choices', initial);
  const { media, ask, when, second, side, list } = draft.value;
  const edit = (patch: Partial<Document>) => draft.set(old => ({ ...old, ...patch }));
  const file = useVideoInput(media => edit({media}));
  const task = useTask();
  const { store } = useApp();
  const assets = useCollection('assets')?.filter(a=>a.kind==='video');
  const [player,setPlayer] = useState<{blob:Blob;doc:Document;data:PlayerData}>();
  const preview = useRef<HTMLVideoElement>(null);
  const source = useUrl(media?.blob);
  const url = useUrl(player?.doc === draft.value ? player.blob : undefined);
  const mode = timings.indexOf(when);
  const duration = media?.seconds ?? 0;
  const at = duration ? questionTime(duration,mode,Math.max(0,Math.min(second,duration))) : 0;
  const position = duration ? at / duration : mode === 2 ? 1 : mode === 1 ? .5 : 0;
  const seek = () => {
    const el = preview.current;
    if (el && el.readyState > 0) el.currentTime = Math.min(at, Math.max(0,duration-.03));
  };
  useEffect(seek,[at,duration]);
  const create = () => task.run(async ({signal}) => {
    if (!media) throw Error('Choose your main video first.');
    const data = await preparePlayer(media.blob,duration,ask,side,mode,list,
      async id => (await store.assets.get(id))?.blob,second);
    signal.throwIfAborted();
    setPlayer({data,blob:exportPlayer(data),doc:draft.value});
  });
  const change = (id: number, part: Partial<Choice>) =>
    edit({list:list.map(c=>c.id===id ? {...c,...part} : c)});
  if (!draft.ready) return <p role="status">Opening your edits…</p>;
  return <AppPage title="Viewer choices" className="md">
    <p className="md-sub">Pause a video for a question and let viewers choose what to play or open next.</p>
    <DraftBar draft={draft} locked={task.busy}/>
    <fieldset className="iv" disabled={task.busy}>
      <section className="iv-video" aria-label="Preview">
        <div className="iv-screen" data-side={side.toLowerCase()}>
          {media ? <video muted playsInline ref={preview} src={source || undefined} onLoadedMetadata={seek}/> : <Pic of="maker" at="50% 30%" />}
          <div>
            <b>{ask || 'Your question'}</b>
            <p>{list.map(c=><span key={c.id}>{c.text || 'Button'}</span>)}</p>
          </div>
        </div>
        <div className="iv-time" aria-hidden="true"><i style={{left:position*100+'%',translate:-position*100+'%'}} /></div>
        <p className="iv-when">{media ? media.name+' · '+duration.toFixed(2)+'s' : 'Example layout'} · {mode===3 ? second+'s' : when}</p>
        <div className="iv-add" {...file.drop}>
          <h2>Your video</h2><p>Use MP4, MOV or WebM. All videos together must fit within 100 MB.</p>
          {file.input}
          <button onClick={file.choose} className="md-dark"><CloudUp size={16} aria-hidden="true"/>{media?'Change video':'Choose a video'}</button>
          <button className="md-btn" onClick={file.library}>Library</button>
          {!media && <Example load={file.load}/>}
        </div>
      </section>
      <section className="iv-set" aria-label="Question and buttons">
        <label className="md-label" htmlFor="iv-ask">Question</label>
        <div className="md-box"><input id="iv-ask" type="text" value={ask} maxLength={80} onChange={e=>edit({ask:e.target.value})}/></div>
        <h2>Show it</h2><Switch label="Show it" className="iv-timing" value={when} onChange={when=>edit({when})} options={timings.map(value=>({value}))}/>
        {mode===3 && <label>Question time (s)<input className="input" type="number" min={0} max={duration || undefined} step=".1"
          value={second} onChange={e=>edit({second:Number(e.target.value)})}/></label>}
        <h2>Place of the buttons</h2>
        <Switch label="Place of the buttons" value={side} onChange={side=>edit({side})} options={['Bottom','Side'].map(value=>({value}))}/>
        <h2>Buttons</h2>
        <ul>{list.map((c,i)=><li key={c.id}>
          <div className="md-box"><input type="text" aria-label={'Text of button '+(i+1)} placeholder="Text on the button"
            maxLength={40} value={c.text} onChange={e=>change(c.id,{text:e.target.value})}/></div>
          <Drop label={'Button '+(i+1)+' leads to'} value={c.goal} options={goals} onChange={goal=>change(c.id,{goal})}/>
          <button type="button" className="md-btn md-round" aria-label={'Remove button '+(i+1)} disabled={list.length===1}
            onClick={()=>edit({list:list.filter(o=>o.id!==c.id)})}><Trash2 size={16} aria-hidden="true"/></button>
          {c.goal==='A web page' && <input className="input" aria-label="Destination URL" type="url" placeholder="https://"
            value={c.address??''} onChange={e=>change(c.id,{address:e.target.value})}/>}
          {c.goal==='Next part' && <label>Jump to second <input type="number" min={0} max={duration || undefined} step=".1" className="input"
            value={c.time??0} onChange={e=>change(c.id,{time:Number(e.target.value)})}/></label>}
          {c.goal==='Another video' && <>
            <select className="input" aria-label="Next video" value={c.assetId??''} onChange={e=>change(c.id,{assetId:e.target.value})}>
              <option value="">Choose a library video</option>
              {assets?.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            {assets && !assets.length && <p>Save a clip to the library first, or choose a different action.</p>}
            {c.assetId && assets && !assets.some(a=>a.id===c.assetId) && <p role="alert">The saved video is missing. Choose another video.</p>}
          </>}
        </li>)}</ul>
        <div className="iv-foot">
          <button type="button" className="md-btn" disabled={list.length===4}
            onClick={()=>edit({list:[...list,{id:Math.max(...list.map(c=>c.id))+1,text:'',goal:goals[0]!}]})}>
            <Plus size={14} aria-hidden="true"/>Add a button
          </button>
          <button disabled={!media} onClick={()=>void create()} className="md-dark">Create Viewer choices</button>
        </div>
      </section>
    </fieldset>
    {task.busy && <p role="status">Preparing the player…</p>}
    {task.error && <p role="alert">{task.error}</p>}
    {player && url && <article className="mg-result">
      <h2>Test the buttons</h2>
      <Preview data={player.data}/>
      <a className="md-dark" download="interactive.html" href={url}>Download standalone HTML</a>
    </article>}
  </AppPage>;
}
