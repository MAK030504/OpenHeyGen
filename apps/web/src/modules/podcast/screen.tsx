/** Cast, review and record dialogue one speaker turn at a time. */
import { ArrowRightLeft, AudioLines, Check, ChevronDown, Globe, Search, WandSparkles } from 'lucide-react';
import { useState, useRef } from 'react';
import { LANGUAGES } from '../../pages/common/languages.ts';
import { CloudUp, Flag } from '../../shell/icons.tsx';
import { estimateScene, generateScene, hasConsent, usesMotion } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { voiceSourceFor } from '../../editor/context.tsx';
import { download, money } from '../../pages/common/format.ts';
import { DataNote, SetupNotice } from '../../pages/common/sources.tsx';
import { draftArchive, useRevisions } from '../../pages/agent/authoring.ts';
import { episodeProject, trial, updateEpisode, type Episode, type Speaker } from './episode.ts';
import { Invitations } from './invitations.tsx';
import { usePodcastWriter } from './podcastfy.tsx';
import { useRoute } from '../../router.ts';
import { useApp,useCollection,useAssetUrl } from '../../services.tsx';
import { ChooseAvatar,AvatarPhoto } from '../../pages/batch/choose.tsx';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { PlayVoice } from '../../pages/voices/sample.tsx';
import { openNew } from '../../pages/common/projects.ts';
import { writeDraft, readDocument, writeSceneList } from '../../pages/common/draft-text.ts';
import { cleanPicture } from '../../pages/common/photo.ts';
import { progressText, useTask } from '../../pages/common/use-task.ts';
import { reviewDialogue, turns } from './script.ts';
import { Float, Drop } from '../common/float.tsx';
import { Pic, Switch, Toggle } from '../common/parts.tsx';
import { BackToApps, useTitle } from '../frame.tsx';
import './podcast.css';

const FIRST: Speaker = { name: 'Presenter 1', language:'English', pic: 'presenter', at: '49% 30%' }; const SECOND: Speaker = { name: 'Presenter 2', language:'English', pic: 'maker', at: '49% 30%' };
function Face({of}:{of:Speaker}) {
 const avatar=useCollection('avatars')?.find(a=>a.id===of.id);
 return avatar?<AvatarPhoto assetId={avatar.photoAssetId}/>:<Pic of={of.pic} at={of.at} zoom={1.25} />;
}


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
 const {store,bound}=useApp();
 const close=()=>setPicker('');
 const select=async(id:string)=>{const a=await store.avatars.get(id);if(a && hasConsent(a))update({...of,id,name:a.name,voice:a.voice??of.voice});close();};
 return <section className="pod-person" aria-label={role}><h2>{role}</h2>
 <div className="pod-pill">
 <button type="button" className="pod-change" aria-label={`Change ${role}`} onClick={()=>setPicker('avatar')}/>
 <i><Face of={of}/></i><b>{of.id?of.name:'Choose Avatar'}</b>
 <div><button type="button" className="pod-voice" aria-label={`Pick a voice for ${role}`} onClick={()=>setPicker('voice')}><AudioLines size={14}/><span>{of.voice?.name??'Pick a voice'}</span></button>
 <PlayVoice key={JSON.stringify(of.voice)} voice={of.voice} label={`Play ${role} sample`} className="pod-play" onChoose={()=>setPicker('voice')}/></div></div>
 {of.voice && of.voice.providerId!==bound('voice')?.adapter.manifest.id && <a href="#/settings?stage=voice">Choose the source for this voice</a>}
 <Language role={role} value={of.language} setValue={language=>update({...of,language})}/>
 {picker==='avatar'?<ChooseAvatar open avatars={avatars} used={[]} onPick={select} onNone={of.id?()=>{update({...of,id:undefined});close()}:undefined} onClose={close}/>:null}
 {picker==='voice'?<VoiceDialog open value={of.voice??null} onPick={voice=>{update({...of,voice});close()}} onClose={close}/>:null}
 </section>
}
function TurnAudio({id}:{id:string}) {
  const url=useAssetUrl(id);
  return url?<audio aria-label="Play saved take" controls src={url}/>:<small>Reload or regenerate if the recording is missing.</small>;
}

export default function PodcastScreen() {
  useTitle('Video Podcast');
  const app=useApp(), task=useTask();
  const documentWriter=usePodcastWriter(task);
  const invitation=useRoute().query.get('guest');
  const empty:Episode={cast:[FIRST,SECOND],own:false,topic:'',script:'',layout:'16:9 Wide',
    writer:app.bound('script')?'studio':'document',
    scene:'',length:'1 min',quality:app.settings.resolution,shots:'Centered',takes:{}};
  const edits=useRevisions(empty);
  const episode=edits.value;
  const {cast,own,topic,script,photo,layout,quality,length,scene,shots,takes}=episode;
  const writer=app.bound('script'), face=app.bound('talking-photo');
  const fromDocument=episode.writer==='document';
  const doc=useRef<HTMLInputElement>(null),reference=useRef<HTMLInputElement>(null);
  const [savedId,setSavedId]=useState(()=>crypto.randomUUID() as string);
  const save=async(value:Episode)=>{
    const title=(value.own?value.script:value.topic).trim().slice(0,65) || 'Podcast';
    await app.store.storyboards.put({id:'podcast:'+savedId,title,createdAt:Date.now(),content:value});
  };
  const [saved,show]=useState<{id:string;title:string}[]>([]);
  const edit=(patch:Partial<Episode>,field='')=>edits.set(updateEpisode(episode,patch),field);
  const select=(i:number,s:Speaker)=>edit({cast:i===0?[s,cast[1]]:[cast[0],s]});
  let lines:ReturnType<typeof turns>=[],error='';
  if (own && script.trim()) {
    try {lines=turns(script);} catch(e){error=(e as Error).message;}
  }
  const record=(index:number)=>task.run(async({signal,onProgress})=>{
    const project=await episodeProject(episode,app.store,signal);
    const turn=project.scenes[index]!;
    const voice=voiceSourceFor(app,turn);
    if (!voice || !face || !turn.avatarId || !turn.voice) throw Error('Choose both an avatar and an available voice for this turn.');
    const estimate=estimateScene(turn,voice,face,quality);
    const providers=[voice.adapter.manifest,face.adapter.manifest].map(m=>m.name+' · '+m.dataSent).join('\n');
    if (!confirm('Generate only turn '+(index+1)+'? Estimate '+money(estimate)+'.\n'+providers+
        '\nContinue only with permission to use and send this portrait and voice. Submitted work may incur charges.')) return;
    signal.throwIfAborted();
    const take=await generateScene({store:app.store,scene:turn,voice,talkingPhoto:face,resolution:quality,
      fresh:!!turn.take,signal,onProgress:p=>onProgress({...p,note:'Turn '+(index+1)+' · '+(p.note || p.step)})});
    signal.throwIfAborted();
    const result={...episode,takes:{...takes,[index]:take}};
    edits.set(result);
    await save(result);
    app.toast('Saved the new recording and episode.');
  });
  const create=()=>task.run(async ({signal,onProgress})=>{
    if (!own) {
      let dialogue:string|undefined;
      if (fromDocument) dialogue=await documentWriter.draft(episode,{signal,onProgress});
      else {
        if(writer?.adapter.manifest.location==='browser' && cast.some(s=>s.language!=='English')) throw Error('Select English for both speakers or choose a multilingual writer.');
        const result=await writeSceneList(app,
          'Write a '+length+' dialogue. Host speaks '+cast[0].language+'. Guest speaks '+cast[1].language+'. Topic: '+topic,
          signal,{format:'podcast',targetSeconds:parseInt(length)*60},onProgress);
        if (result.length) dialogue=reviewDialogue(result);
      }
      if(dialogue) {
        const next=updateEpisode(episode,{script:dialogue,own:true});
        edits.set(next);
        await save(next);
      }
      return;
    }
    const project=await episodeProject(episode,app.store,signal);
    let assetId:string|undefined;
    try{
      if(photo){
        const blob=await cleanPicture(photo);
        signal.throwIfAborted();
        assetId=(await app.store.addAsset({kind:'image',name:photo.name,blob})).id;
        for(const s of project.scenes) {
          s.background={kind:'image',assetId};
          if(shots==='Centered') s.layout={mode:'circle',radius:0,scale:.85,x:.5,y:.5};
        }
      }
      signal.throwIfAborted();
      await save(episode);
      signal.throwIfAborted();
      await openNew(app.store,project);
    }catch(error){if(assetId)await app.store.assets.remove(assetId);throw error;}
    app.updateSettings({resolution:quality});
  });
  const upload=async(file:File)=>{
    if (!own || /\.(vtt|srt)$/i.test(file.name)) return readDocument(file);
    if(!/\.(txt|md|markdown)$/i.test(file.name) || file.size>1048576) throw Error('Choose a text or Markdown file up to 1 MB.');
    return (await file.text()).replace(/^\uFEFF/,'');
  };
  return <div className="af md pod">
    <input ref={doc} hidden type="file" accept={own?'.txt,.md,.markdown,.srt,.vtt':'.pdf,.pptx,.docx,.txt,.md,.markdown,.srt,.vtt'} onChange={e=>{
      const f=e.target.files?.[0];e.target.value='';
      if(f)void task.run(async({signal,onProgress})=>{
        const deck=!own && /\.(pdf|pptx|docx)$/i.test(f.name);
        const text=deck
          ? await (await import('../../pages/slides/read.ts')).documentNotes(f,signal,note=>onProgress({phase:'running',note}))
          : await upload(f);
        signal.throwIfAborted();
        edit(own?{script:text}:{topic:text,writer:deck?'document':episode.writer});
      });
    }}/>
    <input ref={reference} hidden type="file" accept="image/jpeg,image/webp,image/png" onChange={e=>{
      const image=e.target.files?.[0]; e.target.value='';
      if (image) edit({photo:image});
    }}/>
    <BackToApps />
    <div className="pod-card">
      <header><div className="pod-blur" aria-hidden="true">{cast.map(s=><span key={s.pic}><Pic of={s.pic}/></span>)}</div><h1>New Podcast</h1>
        <div className="pod-faces" aria-hidden="true">{cast.map(s=><i key={s.pic}><Face of={s}/></i>)}</div></header>
      <div className="pod-body" inert={task.busy}>
        <p>Turn a document or conversation into a video with two presenters, then finish and export in Studio.</p>
        <div className="pod-actions">
          <Button onClick={()=>{
            if ((topic || script || photo || cast[0].id || cast[1].id || edits.canUndo) &&
              !confirm('Start a new episode? Save your changes first if you want to keep them.')) return;
            edits.reset(empty);setSavedId(crypto.randomUUID());show([]);
          }}>New episode</Button>
          <Button onClick={()=>edit({own:true,script:trial})}>Try a sample conversation</Button>
          <Button disabled={!edits.canUndo} onClick={edits.undo}>Undo</Button>
          <Button disabled={!edits.canRedo} onClick={edits.redo}>Redo</Button>
          <Button onClick={()=>void task.run(async()=>{await save(episode);app.toast('Episode saved in this browser.');})}>Save episode</Button>
          <Button onClick={()=>void task.run(async()=>{
            const entries=(await app.store.storyboards.list()).filter(item=>item.id.startsWith('podcast:'));
            show(entries.map(({id,title})=>({id,title})));
            if(!entries.length)app.toast('No saved episodes yet.');
          })}>Saved episodes</Button>
          {saved.length>0 && <select className="input" aria-label="Open episode" value="" onChange={e=>{
            const id=e.target.value;
            if(id) void task.run(async()=>{
              const entry=await app.store.storyboards.get(id);
              if(!entry) throw Error('That episode is no longer available. Refresh the list.');
              edits.reset(entry.content as Episode);setSavedId(id.slice(8));show([]);
            });
          }}>
            <option value="">Choose an episode</option>
            {saved.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
          </select>}
          {own && lines.length>0 && <Button onClick={()=>void task.run(async({signal})=>{
            const archive=await draftArchive(episode,script,signal);
            download(archive,'podcast-script.zip');
          })}>Download script and settings</Button>}
        </div>
        <div className="pod-cast">
          <Person role="Host" of={cast[0]} update={s=>select(0,s)} />
          <button type="button" className="md-btn md-round pod-swap" aria-label="Swap speakers" onClick={()=>edit({cast:[cast[1],cast[0]]})}><ArrowRightLeft size={16} aria-hidden="true" /></button>
          <Person role="Guest" of={cast[1]} update={s=>select(1,s)} />
        </div>
        <Invitations key={invitation} onPick={avatar=>select(1,{...cast[1],name:avatar.name,id:avatar.id})}
          onRemove={id=>edit({cast:[cast[0].id===id?{...cast[0],id:undefined}:cast[0],cast[1].id===id?{...cast[1],id:undefined}:cast[1]]})}/>
        <SetupNotice stage="voice" purpose="Voice samples" />
        <label className="md-label pod-text-label" htmlFor="pod-text">{own?'Your Script':'Podcast Content'}</label>
        <div className="md-box pod-text"><textarea id="pod-text" value={own?script:topic} onChange={e=>edit(own?{script:e.target.value}:{topic:e.target.value},'dialogue')}
          placeholder={own?'Host: What are we learning today?\nGuest: How to record a podcast.':'Describe the episode or attach a document.'}/>
          <div><button onClick={()=>doc.current?.click()} className="md-btn md-round" aria-label="Attach a document"><CloudUp size={16} aria-hidden="true" /></button>
            {!own && !fromDocument && writer && <button onClick={()=>void task.run(async({signal,onProgress})=>{
              const idea=await writeDraft(app,'Suggest one specific podcast topic in a sentence. '+topic,signal,10,onProgress);
              if(idea)edit({topic:idea});
            })} className="md-btn md-round" aria-label="Suggest a topic"><WandSparkles size={16} aria-hidden="true" /></button>}
            <i aria-hidden="true" /><Toggle label="Use my own script" checked={own} onChange={own=>edit({own})} /></div>
        </div>
        {!own && <>
          <p className="small">Attach a PDF, Word document, PowerPoint deck, text file or captions. You can edit the extracted text here.</p>
          <Switch<'document'|'studio'> label="Draft with" value={fromDocument?'document':'studio'} onChange={writer=>edit({writer})}
            options={[{value:'document',text:'Document writer'},{value:'studio',text:'Studio writer'}]}/>
          {fromDocument ? documentWriter.panel : <><SetupNotice stage="script" purpose="Writing a dialogue"/><DataNote stage="script"/></>}
        </>}
        {error && <Notice tone="danger">{error}</Notice>}
        {own && lines.length>0 && <details className="pod-turns" open>
          <summary>Review {lines.length} turns</summary>
          <p>Edit a line in the script to change that turn. A voice and portrait are required for a recording.</p>
          <SetupNotice stage="talking-photo" purpose="Recording a turn"/>
          <DataNote stage="voice"/><DataNote stage="talking-photo"/>
          {lines.map((line,i)=>{
            const person=cast[line.speaker], take=takes[i];
            const ready=!!face && person.id && person.voice && person.voice.providerId===app.bound('voice')?.adapter.manifest.id;
            return <article key={i}>
              <strong>{i+1} · {line.speaker?'Guest':'Host'}</strong><p>{line.text}</p>
              {ready && <Button aria-label={(take?'Regenerate':'Generate')+' turn '+(i+1)} onClick={()=>void record(i)}>{take?'Regenerate this turn':'Generate this turn'}</Button>}
              {take?.segments.map((seg,j)=><TurnAudio key={j} id={seg.audioAssetId}/>)}
            </article>;
          })}
        </details>}
        <h2>Quality</h2>
        <Switch label="Quality" className="pod-quality" value={quality} onChange={value=>edit({quality:value})}
          options={[{value:'480p',text:<>Draft<small>480p</small></>},{value:'720p',text:<>Standard<small>720p</small></>}]} />
        <div className="pod-two">
          <div><h2>Video Layout</h2><Drop label="Video Layout" value={layout} options={['16:9 Wide','9:16 Tall']} onChange={value=>edit({layout:value})}/></div>
          <div><h2>Camera</h2><Drop label="Camera" value={shots} options={['Centered','Close-ups','Alternating sides']} onChange={value=>edit({shots:value})}/></div>
          {!own && <div><h2>Target length</h2><Drop label="Length" value={length} options={['1 min','2 min','3 min']} onChange={value=>edit({length:value})}/></div>}
        </div>
        {face && usesMotion(face) && <><label className="md-label pod-scene-label" htmlFor="pod-scene">Movement</label>
          <div className="md-box pod-scene"><textarea id="pod-scene" value={scene} maxLength={500} onChange={e=>edit({scene:e.target.value},'movement')}
            placeholder="For example, nod gently as you speak."/></div></>}
        <button onClick={()=>photo?edit({photo:undefined}):reference.current?.click()} className="md-btn md-small"><CloudUp size={16} aria-hidden="true" />{photo?'Remove '+photo.name:'Background image'}</button>
      </div>
      <footer><div>
        {task.busy?<p role="status">{progressText(task.progress,'Preparing episode…')}</p>:<p>{own?'Start each line with Host: or Guest:. Continuations stay with the last speaker. Opening Studio saves this episode and sets your default quality.':'Review the draft before making any recordings. Speaker languages guide the writer.'}</p>}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
        {task.warning && <Notice tone="warn">{task.warning}</Notice>}
      </div>
      {task.busy?<button className="md-dark" onClick={task.cancel}>Cancel</button>
        : !own && !fromDocument && !writer?<a className="btn" href="#/settings?stage=script">Choose writer</a>
        : <button className="md-dark" disabled={own?!lines.length:!topic.trim() || (fromDocument && !documentWriter.ready)} onClick={()=>void create()}>{own?'Open in Studio':'Write script'}</button>}
      </footer>
    </div>
  </div>;
}
