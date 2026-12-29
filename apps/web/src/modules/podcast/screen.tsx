/** Two speakers, a topic or a script, and how the video should look. Nothing is made yet. */
import { ArrowRightLeft, AudioLines, Check, ChevronDown, CircleUserRound, Globe, ImageUp, Play, Search, WandSparkles } from 'lucide-react';
import { useState, useRef } from 'react';
import { LANGUAGES } from '../../pages/common/languages.ts';
import { CloudUp, Flag, Gold } from '../../shell/icons.tsx';
import type { VoiceChoice } from '@openheygen/contracts';
import { useApp,useCollection } from '../../services.tsx';
import { ChooseAvatar,AvatarPhoto } from '../../pages/batch/choose.tsx';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { PlayVoice } from '../../pages/voices/sample.tsx';
import { draftProject,openNew } from '../../pages/common/projects.ts';
import { writeDraft, readDocument } from '../../pages/common/draft-text.ts';
import { cleanPicture } from '../../pages/common/photo.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { turns } from './script.ts';
import { Float, Drop } from '../common/float.tsx';
import { Note, Pic, Switch, Toggle, type PicName } from '../common/parts.tsx';
import { BackToApps, useTitle } from '../frame.tsx';
import './podcast.css';

interface Speaker { name: string; voice?: VoiceChoice|null; id?:string; language:string; pic: PicName; at: string }
const FIRST: Speaker = { name: 'Presenter 1', language:'English', pic: 'presenter', at: '49% 30%' }; const SECOND: Speaker = { name: 'Presenter 2', language:'English', pic: 'maker', at: '49% 30%' };
function Face({of}:{of:Speaker}) {
 const avatar=useCollection('avatars')?.find(a=>a.id===of.id);
 return avatar?<AvatarPhoto assetId={avatar.photoAssetId}/>:<Pic of={of.pic} at={of.at} zoom={1.25} />;
}
const paid = (value: string) => ({ value, mark: <Gold size={14} /> });

function Language({ role,value,setValue }: { role: string;value:string;setValue:(s:string)=>void }) {
  const [find, setFind] = useState('');
  const list = LANGUAGES.filter((l) => l.toLowerCase().includes(find.trim().toLowerCase()));
  return <div className="pod-lang"><span aria-hidden="true">{role} Language</span><Float label={`${role} Language: ${value}`} name={`${role} Language`} gap={4} className="pod-field" panel="pod-langs" trigger={<>{value === 'English' ? <Flag /> : <Globe size={15} aria-hidden="true" />}<span>{value}</span><ChevronDown size={16} aria-hidden="true" /></>}>{(close) => <>
    <div className="pod-find"><Search size={16} aria-hidden="true" /><input type="text" aria-label="Search language" placeholder="Search language.." value={find} onChange={(e) => setFind(e.target.value)} /></div>
    <div className="pod-list" role="listbox" aria-label={`${role} Language`}>{list.map((l) => <button key={l} type="button" role="option" aria-selected={l === value} onClick={() => { setValue(l); setFind(''); close(); }}><Globe size={14} aria-hidden="true" /><span>{l}</span>{l === value ? <Check size={14} aria-hidden="true" /> : null}</button>)}{list.length ? null : <p>No language with that name</p>}</div>
  </>}</Float></div>;
}
function Person({ role, of,update }: { role: string; of: Speaker;update:(s:Speaker)=>void }) {
 const [picker,setPicker]=useState(''); const avatars=useCollection('avatars')??[];
 const {store}=useApp();
 const close=()=>setPicker('');
 const select=async(id:string)=>{const a=await store.avatars.get(id);if(a)update({...of,id,name:a.name,voice:of.voice??a.voice});close();};
 return <section className="pod-person" aria-label={role}><h2>{role}</h2>
 <div className="pod-pill">
 <button type="button" className="pod-change" aria-label={`Change ${role}`} onClick={()=>setPicker('avatar')}/>
 <i><Face of={of}/></i><b>{of.id?of.name:'Choose Avatar'}</b>
 <div><button type="button" className="pod-voice" aria-label={`Choose ${role} voice`} onClick={()=>setPicker('voice')}><AudioLines size={14}/><span>{of.voice?.name??'Choose voice'}</span></button>
 <PlayVoice voice={of.voice} label={`Play ${role} sample`} className="pod-play" onChoose={()=>setPicker('voice')}/></div></div>
 <Language role={role} value={of.language} setValue={language=>update({...of,language})}/>
 {picker==='avatar'?<ChooseAvatar open avatars={avatars} used={[]} onPick={select} onClose={close}/>:null}
 {picker==='voice'?<VoiceDialog open value={of.voice??null} onPick={voice=>{update({...of,voice});close()}} onClose={close}/>:null}
 </section>
}
export default function PodcastScreen() {
  useTitle('Video Podcast');
  const [cast, setCast] = useState<[Speaker, Speaker]>([FIRST, SECOND]); const [own, setOwn] = useState(false); const [topic, setTopic] = useState(''); const [script, setScript] = useState('');
  const app=useApp(),task=useTask();
  const [photo,setPhoto]=useState<File>(); const doc=useRef<HTMLInputElement>(null),reference=useRef<HTMLInputElement>(null);
  const [quality, setQuality] = useState<'480p' | '720p'>(app.settings.resolution); const [layout, setLayout] = useState('16:9 Landscape'); const [length, setLength] = useState('1 min'); const [scene, setScene] = useState('');
  const create=()=>task.run(async ({signal})=>{
    if(!own){
      const result=await writeDraft(app,`Write a ${length} dialogue. Prefix every line with Host: (speak ${cast[0].language}) or Guest: (speak ${cast[1].language}). No directions or headings. Topic: ${topic}`,signal,parseInt(length)*60);
      if(result){setScript(result);setOwn(true);}
      return;
    }
    const lines=turns(script);
    const project=draftProject({title:'Podcast · '+lines[0]!.text.slice(0,55),aspect:layout.startsWith('9')?'9:16':'16:9',scripts:lines.map(l=>l.text)});
    for(const [i,line] of lines.entries()){
      const who=cast[line.speaker], s=project.scenes[i]!;
      s.avatarId=who.id??null; s.voice=who.voice??null; s.motionPrompt=scene; s.language=who.language;
    }
    let assetId:string|undefined;
    try{
      if(photo){
        const blob=await cleanPicture(photo);signal.throwIfAborted();
        assetId=(await app.store.addAsset({kind:'image',name:photo.name,blob})).id;
        for(const s of project.scenes){s.background={kind:'image',assetId};s.layout={mode:'circle',radius:0,scale:.85,x:.5,y:.5}}
      }
      signal.throwIfAborted();
      await openNew(app.store,project);
      app.updateSettings({resolution:quality});
    }catch(error){if(assetId)await app.store.assets.remove(assetId);throw error;}
  });
  return <div className="af md pod">
  <input ref={doc} hidden type="file" accept=".txt,.md,.srt,.vtt" onChange={e=>{const f=e.target.files?.[0];if(f)void task.run(async()=>{const t=await readDocument(f);(own?setScript:setTopic)(t)});e.target.value='';}}/>
  <input ref={reference} hidden type="file" accept="image/jpeg,image/webp,image/png" onChange={e=>{setPhoto(e.target.files?.[0]);e.target.value=''}}/><BackToApps />
    <div className="pod-card">
      <header><div className="pod-blur" aria-hidden="true">{cast.map((s) => <span key={s.pic}><Pic of={s.pic} /></span>)}</div><h1>New Podcast</h1>
        <div className="pod-faces" aria-hidden="true">{cast.map((s) => <i key={s.pic}><Face of={s} /></i>)}</div></header>
      <div className="pod-body">
        <div className="pod-cast"><Person role="Host" of={cast[0]} update={s=>setCast([s,cast[1]])} /><button type="button" className="md-btn md-round pod-swap" aria-label="Swap speakers" title="Swap speakers" onClick={() => setCast(([a, b]) => [b, a])}><ArrowRightLeft size={16} aria-hidden="true" /></button><Person role="Guest" of={cast[1]} update={s=>setCast([cast[0],s])} /></div>
        <label className="md-label pod-text-label" htmlFor="pod-text">{own ? 'Your Script' : 'Podcast Content'}</label>
        <div className="md-box pod-text"><textarea id="pod-text" value={own ? script : topic} onChange={(e) => (own ? setScript : setTopic)(e.target.value)} placeholder={own ? 'Paste what both speakers say. Start each line with "Host:" or "Guest:" so that every voice gets its own words.' : 'Describe the idea, paste some notes, or add a document with what the two should talk about. You can also name the language and the tone you want the talk to have.'} />
          <div><button onClick={()=>doc.current?.click()} className="md-btn md-round" aria-label="Attach a document"><CloudUp size={16} aria-hidden="true" /></button><button onClick={()=>void task.run(async({signal})=>{const t=await writeDraft(app,'Suggest one specific podcast topic in a sentence. '+topic,signal,10);if(t)setTopic(t)})} className="md-btn md-round" aria-label="Suggest a topic" disabled={own||task.busy}><WandSparkles size={16} aria-hidden="true" /></button><i aria-hidden="true" /><Toggle label="Use my own script" checked={own} onChange={setOwn} /></div></div>
        <h2>Quality</h2>
        <Switch label="Quality" className="pod-quality" value={quality} onChange={setQuality} options={[{ value: '480p', text: <>Draft<small>480p</small></> }, { value: '720p', text: <>Standard<small>720p</small></> }]} />
        <div className="pod-two"><div><h2>Video Layout</h2><Drop label="Video Layout" value={layout} options={['16:9 Landscape', '9:16 Portrait']} onChange={setLayout} /></div><div><h2>Length</h2><Drop label="Length" value={length} options={['1 min', paid('2 min'), paid('3 min')]} onChange={setLength} /></div></div>
        <label className="md-label pod-scene-label" htmlFor="pod-scene">Scene Instructions <small>(optional)</small></label>
        <div className="md-box pod-scene"><textarea id="pod-scene" value={scene} onChange={(e) => setScene(e.target.value)} placeholder="Say how the room should look, where the camera stands, or which angles you would like to see during the talk." /><button onClick={()=>photo?setPhoto(undefined):reference.current?.click()} className="md-btn md-small"><CloudUp size={16} aria-hidden="true" />{photo?'Remove '+photo.name:'Background image'}</button></div>
      </div>
      <footer><div>{own ? <><p>A script of up to about 150 words fits into one minute of finished video.</p><p>The words are spoken as you wrote them, so leave out notes and stage directions. Lines without a name in front go to the person who spoke last, and empty lines are left out.</p></> : <p>Length and speaker languages guide the script writer. Review the dialogue before opening Studio.</p>}</div>
        <button className="md-dark" disabled={!(own?script:topic).trim()} onClick={task.busy?task.cancel:()=>void create()}>{task.busy?'Cancel':own?'Generate Preview':'Write script'}</button></footer>
    </div>
    {task.error?<p role="alert">{task.error}</p>:null}<p className="small muted">Preview opens the scene editor. Choose missing avatars and voices there. Quality updates your Studio default.</p>
  </div>;
}
