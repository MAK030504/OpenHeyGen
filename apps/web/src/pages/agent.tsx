import { confirmNewCharge } from './common/sources.tsx';
/** Scene planner: a brief goes in, a storyboard comes out that you can change, and the studio opens with it. */
import type { Aspect, VoiceChoice } from '@openheygen/contracts';
import { estimateSpeechSeconds, hasConsent } from '@openheygen/studio-core';
import { Button, IconButton, Notice, MenuItem, Popover } from '@openheygen/ui-theme';
import { ArrowDown, ArrowRight, ArrowUp, Expand, Plus, Shrink, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppPage } from '../modules/frame.tsx';
import { useApp, useCollection } from '../services.tsx';
import { PHONE, useMedia } from '../shell/use-media.ts';
import { Glow } from '../shell/glow.tsx';
import { forgetBrief, planScenes, waitingBrief, type PlanRequest } from './agent/brief.ts';
import { BoardHistory, type Storyboard } from './agent/history.tsx';
import { Look } from './agent/look.tsx';
import { AvatarPart, BriefOptions, FilmSwitch, ModePart, MorePart, ShapePart, VoicePart, WriterPart } from './agent/parts.tsx';
import { splitPanel } from './common/storyboard.ts';
import { useTabDraft } from './common/tab-draft.ts';
import { Rows } from './agent/rows.tsx';
import { applyStyle, type Style } from './agent/style.ts';
import { cleanPicture } from './common/photo.ts';
import { money, plural } from './common/format.ts';
import { useAttachments } from './common/attachments.tsx';
import { exampleRows, openStoryboard, showcase, type StoryRow as Row } from './landing/showcase.ts';
import { useRevisions } from './agent/authoring.ts';
import { priorTakes, revisePanels } from './agent/revision.ts';
import { readLink } from './agent/reference.ts';
import { titleFrom } from './common/script-text.ts';
import { DataNote } from './common/sources.tsx';
import { progressText, useTask } from './common/use-task.ts';
import './agent/agent.css';

const emptyBoard={text:'',title:'',aspect:'',localOnly:false,avatar:'',seconds:60,scenes:[] as Omit<Row,'picture'>[],missingMedia:false};
function Preview({picture}:{picture:Blob}) {
  const [src,set] = useState<string>();
  useEffect(() => { const url=URL.createObjectURL(picture);set(url);return ()=>URL.revokeObjectURL(url); },[picture]);
  return <img width={130} src={src} alt="Generated background"/>;
}
const row = (text = ''): Row => ({ id: crypto.randomUUID(), text });

export default function VideoAgent() {
  const app = useApp(); const { store } = app; const task = useTask();
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? []; const kits = useCollection('brandKits') ?? [];
  const [given] = useState(waitingBrief); useEffect(forgetBrief, []);
  const [incoming] = useState(() => {
    const sample = showcase(given?.showcase);
    return sample ? {title:sample.label, scenes:exampleRows(sample)} : {};
  });
  const {draft,patch:saveBoard,clear:clearBoard}=useTabDraft('agent-plan',emptyBoard,d=>
    ['','16:9','9:16','1:1'].includes(d.aspect)&&d.text.length<=20000&&d.scenes.length<=1000&&d.scenes.every(r=>r&&typeof r.id==='string'&&typeof r.text==='string'&&
      (r.heading===undefined||(typeof r.heading==='string'&&r.heading.length<=100))&&
      (r.example===undefined||!!showcase(r.example))&&!('picture' in r)),
    given?{...incoming,text:given.text,aspect:given.aspect??'',localOnly:given.localOnly??false,avatar:given.avatarId??'',seconds:given.seconds??60}:undefined);
  const [sample,setSample] = useState(() => showcase(given?.showcase ?? draft.scenes.find(r => r.example)?.example));
  const [localOnly, setLocalOnly] = useState(draft.localOnly);
  const configured = app.bound('script'); const source = localOnly ? null : configured;
  const writes = Boolean(source?.adapter.script);
  const [text, setText] = useState(draft.text); const [choices, setChoices] = useState<Omit<PlanRequest, 'text'>>({ style: 'explainer', seconds: draft.seconds }); const [aspect, setAspect] = useState<Aspect | null>((draft.aspect||null) as Aspect|null);
  const [avatarId, setAvatarId] = useState<string|null>(draft.avatar||null); const [voice, setVoice] = useState<VoiceChoice | null>(given?.voice ?? null); const [kitId, setKitId] = useState(given?.brandKitId ?? null);
  const [instructions,instruct]=useState('');
  const [chat, mode] = useState(false);
  const [history, messages] = useState<string[]>([]);
  const [look, style] = useState<Style>({clip:given?.reference});
  const patch = (value:Style) => style(prev=>({...prev,...value}));
  const phone=useMedia(PHONE);
  const edits = useRevisions<Row[] | null>(draft.scenes.length ? draft.scenes : null);
  const {value:plan, set:setPlan} = edits; const [title, setTitle] = useState(draft.title); const [wide, setWide] = useState(phone); const [film, setFilm] = useState(false); const field = useRef<HTMLTextAreaElement>(null);
  // What gets the focus once the list has changed, so that the keyboard does not lose its place.
  const next = useRef<string | null>(null);
  useEffect(() => { const e = next.current && document.getElementById(next.current); next.current = null; if (e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); } }, [plan]);
  const avatar = avatars.find((a) => a.id === avatarId); const kit = kits.find((k) => k.id === kitId);
  const change = (rows: Row[], focus: string) => {
    next.current = focus;
    if (plan) setPlan(rows); else edits.reset(rows);
  };
  const split=(index:number)=>{
    if(!plan)return;
    const current=plan[index]!;
    const cursor=(document.getElementById(current.id) as HTMLTextAreaElement|null)?.selectionStart??0;
    const rows=splitPanel(plan,index,cursor);
    if(rows===plan){task.fail('Place the cursor between two words to split the scene.');return;}
    change(rows,rows[index+1]!.id);
  };

  const files=useAttachments(task.busy,()=>{},'Documents join the brief. Images stay in this browser.', given?.files);
  const [restoreWarning,warn]=useState(!given&&draft.missingMedia);
  const board:Storyboard={version:1,text,title,instructions,avatarId,voice,kitId,aspect,choices,localOnly,chat,messages:history,look,film,rows:plan??[],files:files.files};
  const restore=(saved:Storyboard)=>{
    task.cancel();
    setSample(showcase(saved.rows.find(r=>r.example)?.example));
    setText(saved.text);setTitle(saved.title);instruct(saved.instructions);setAvatarId(saved.avatarId);setVoice(saved.voice);setKitId(saved.kitId);
    setAspect(saved.aspect);setChoices(saved.choices);setLocalOnly(saved.localOnly);
    mode(saved.chat);messages(saved.messages);style(saved.look);setFilm(saved.film);
    edits.reset(saved.rows.length?saved.rows:null);files.replace(saved.files);warn(false);
  };
  useLayoutEffect(()=>{
    saveBoard({text,title,aspect:aspect??'',avatar:avatarId??'',seconds:choices.seconds,localOnly,
      scenes:plan?.map(({id,text,heading,example})=>({id,text,heading,example}))??[],missingMedia:files.attached||!!plan?.some(r=>r.picture)});
  },[text,title,aspect,avatarId,choices.seconds,localOnly,plan,files.attached]);
  const link=()=>{const address=prompt('HTTPS address of a public TXT or Markdown document you can use. Your browser will request this file directly.');if(address)void task.run(async({signal})=>files.add([await readLink(address,signal)]))};
  const brief=[text,...files.files.flatMap(f=>'scripts'in f?f.scripts:[])].join('\n\n').trim();
  const forWriter=(brief:string)=>writes && instructions ? brief+'\n\nWriting instructions: '+instructions : brief;
  const writerPermission = () => !source || source.adapter.manifest.location === 'browser' ||
    confirm('Send your text, attached documents and any conversation or storyboard being revised to ' + source.adapter.manifest.name + '? ' +
      source.adapter.manifest.dataSent + ' The price is unknown. You may be charged.');
  const make = () => task.run(async (ctx) => {
    const input = text.trim() || (!history.length ? brief : '');
    if (!input) throw Error('Enter a message first.');
    let request = brief;
    if (chat) {
      if (!history.length && !plan) {
        messages([brief,'Who will watch this, and what should they do next? Reply with any details or say “go ahead”.']);
        setText(''); field.current?.focus(); return;
      }
      const local = /^scene (\d+)\s*:\s*(.+)$/is.exec(input);
      if (plan && local) {
        const index = Number(local[1])-1;
        if (!plan[index]) throw Error('Choose an existing scene number.');
        change(plan.map((r,i)=>i === index ? {...r,text:local[2]!} : r),'ag-plan');
        messages([...history,input,'Scene ' + local[1] + ' updated.']); setText(''); return;
      }
      if (!writes && plan) throw Error('Use “Scene 1: new words” for a local edit or choose a script writer.');
      request = writes ? [
        'Return the full revised narration, one scene per paragraph. Use these planning messages:',
        ...history, plan ? 'Current storyboard: ' + plan.map((r,i)=>(i+1)+'. '+r.text).join('\n') : '',
        'Request: ' + input
      ].join('\n') : history[0] ?? brief;
    }
    if (request.length>20000) throw Error('Shorten your brief or start a new chat. The limit is 20,000 characters.');
    if (sample && !writes && !files.attached && request===sample.prompt) {
      setTitle(sample.label);
      change(exampleRows(sample), 'ag-plan');
      if (chat) { messages([...history,input,'The example storyboard is ready to edit.']); setText(''); }
      return;
    }
    if (!writerPermission()) return;
    const scenes = await planScenes({ text:forWriter(request), ...choices }, source, ctx);
    if (!ctx.signal.aborted) {
      if (!plan || !chat) setTitle(titleFrom(chat ? history[0] ?? brief : brief));
      change(revisePanels(plan ?? [], scenes), 'ag-plan');
      if (chat) {
        messages([...history,input,writes ? 'Updated the storyboard below.' : 'Your original words are now scenes. Use “Scene 1: new words” to edit locally. A writer can adapt the script for your audience.']);
        setText('');
      }
    }
  });
  const write = (idea: string) => task.run(async (ctx) => {
    if (!writerPermission()) return;
    const scenes = await planScenes({ text:forWriter(idea), ...choices }, source, ctx);
    if (!ctx.signal.aborted) { setText(scenes.join('\n\n')); field.current?.focus(); }
  });
  const pictures = app.bound('image');
  const missing = plan?.filter(r=>r.text.trim() && !r.picture && !r.example) ?? [];
  const quote = (count:number) => {
    const estimate = pictures?.adapter.image?.estimate();
    if (estimate?.usd == null) return 'Unknown cost';
    if (estimate.usd === 0) return 'Free';
    return money({...estimate,usd:estimate.usd*count});
  };
  const illustrate = (rows:Row[]) => task.run(async ({signal,onProgress})=>{
    const provider = pictures;
    if (!provider?.adapter.image) throw Error('Choose an image source in AI sources first.');
    const {image,manifest} = provider.adapter;
    const cost = quote(rows.length);
    if (!confirm('Send the selected scene text to ' + manifest.name + ' for ' + plural(rows.length,'picture') + '? ' +
      manifest.dataSent + ' Estimated total ' + cost + '. Finished pictures are saved in drafts.' +
      (manifest.location==='remote'?' Continue only if you have permission to share all selected text and accept any charges.':''))) return;
    const checkpoint = {id:crypto.randomUUID(),title:'Pictures · '+(title.trim()||titleFrom(rows[0]!.text))};
    let current = board.rows;
    await store.storyboards.put({...checkpoint,createdAt:Date.now(),content:board});
    for (const [index,r] of rows.entries()) {
      onProgress({phase:'running',note:'Drawing picture '+(index+1)+' of '+rows.length});
      signal.throwIfAborted();
      const prompt = 'Background illustration, no lettering. ' + (film ? 'Cinematic light. ' : '') +
        (look.clip ? 'Palette near '+look.clip.color+'. ' : '') + r.text;
      const result = await image.create({prompt,aspect:aspect ?? '16:9',approved:true,confirmNewCharge},{
        credentials:provider.credentials,signal,
        onProgress:p=>onProgress({...p,note:'Picture '+(index+1)+' of '+rows.length+' · '+progressText(p,'Drawing')}),
      });
      const picture = await cleanPicture(result.image); signal.throwIfAborted();
      current = current.map(item=>item.id===r.id?{...item,picture,example:undefined}:item);
      setPlan(current,'batch'+checkpoint.id);
      await store.storyboards.put({...checkpoint,createdAt:Date.now(),content:{...board,rows:current}});
      signal.throwIfAborted();
    }
  });
  const open = () => task.run(async ({signal}) => {
    const rows = (plan ?? []).filter(r=>r.text.trim());
    const scripts = rows.map(r=>r.text.trim());
    if (!scripts.length) throw new Error('Write something in at least one scene first.');
    const speaker = avatar?.id ?? null;
    const narration = voice ?? avatar?.voice ?? null;
    if (avatarId && !speaker) throw Error('That avatar is unavailable or its permission was withdrawn. Choose another avatar or clear the presenter.');
    if (kitId && !kit) throw Error('The saved brand is missing. Select an available brand or clear the brand selection.');
    const takes = await priorTakes(store, rows, speaker, narration, signal);
    await openStoryboard(store, {
      title: title.trim() || titleFrom(scripts[0]!), aspect: aspect ?? '16:9',
      avatarId: speaker, voice:narration, brandKitId: kit?.id ?? null,
    }, rows, files.files, signal, project=>{
      project.scenes.forEach((scene,index)=>{
        const entry=rows[index];
        if (entry) { scene.id=entry.id; scene.take=takes.get(entry.id) ?? null; }
      });
      applyStyle(project,look,film);
    });
    clearBoard();
  });
  const move = (i: number, by: -1 | 1) => { const rows = [...plan!]; rows.splice(i + by, 0, ...rows.splice(i, 1)); change(rows, plan![i]!.id); };
  const seconds = Math.round(plan?.reduce((n, r) => n + (r.text.trim() ? estimateSpeechSeconds(r.text, voice?.speed) : 0), 0) ?? 0);

  const filmSwitch = <FilmSwitch on={film} onChange={setFilm} />;
  const inspiration=wide ? null : <Look look={look} patch={patch} follow={clip=>{
      patch({clip}); setAspect(clip.aspect); setChoices(c=>({...c,seconds:clip.seconds}));
    }} {...choices} onChange={(patch) => setChoices((c) => ({ ...c, ...patch }))} writes={writes} kits={kits} kit={kit} onKit={setKitId} />;
  return <AppPage title="What will your next video be about?" name="Scene planner" className="ag">
    <Glow area="near" />
    <p className="ag-help">Turn a script or an idea into an editable storyboard, then generate and export the video in Studio.</p>
    <div className="ag-cards" inert={task.busy}>{!phone && inspiration}
      <section className={`ag-card ${wide ? 'ag-wide' : ''}`} aria-label="Your video"><i className="ag-edge" aria-hidden="true" />
        <header><h2>Avatar and References</h2><button type="button" className="ag-expand" aria-pressed={wide} aria-label={wide ? 'Show inspiration' : 'Hide inspiration'} title={wide ? 'Show inspiration' : 'Hide inspiration'} onClick={() => setWide(!wide)}>{wide ? <Shrink size={16} aria-hidden="true" /> : <Expand size={16} aria-hidden="true" />}</button>
          <div className="ag-tray"><AvatarPart avatars={avatars} value={avatar} onChange={setAvatarId} /><VoicePart value={voice} onChange={setVoice} /><ShapePart value={aspect} onChange={setAspect} />{wide ? filmSwitch : null}</div><MorePart attach={files.choose} link={link}>{wide ? null : filmSwitch}</MorePart></header>
        <form onSubmit={(e) => { e.preventDefault(); if (brief && !files.busy && !task.busy) void make(); }}>
          <textarea ref={field} aria-label="Your idea or script" maxLength={20_000} placeholder="Write down your idea or paste a script." value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          <BriefOptions kits={kits} kit={kit} onKit={setKitId} notes={instructions} onNotes={instruct} attach={()=>files.choose()} count={files.files.length} writes={writes} disabled={task.busy||files.busy}/>
          <footer><WriterPart writes={writes} busy={task.busy} onWrite={(idea) => void write(idea)} /><ModePart chat={chat} choose={mode} /><button type="submit" className="ag-go" title="Makes a storyboard first" disabled={task.busy || !brief || files.busy || (chat && !!history.length && !text.trim())}><i className="ag-edge" aria-hidden="true" />{chat?'Send message':'Draft scenes'}<ArrowRight size={16} aria-hidden="true" /></button></footer></form></section></div>
    <div className="ag-below">{files.picker}
    {phone && <><Button onClick={()=>setWide(!wide)} aria-expanded={!wide}>{wide?'Add inspiration and set the style':'Close style options'}</Button>{inspiration}</>}
    <BoardHistory board={board} restore={restore} disabled={task.busy||files.busy}/>
    {chat && <section className="ag-chat" aria-label="Conversation">
      {history.map((message,i)=><p key={i}><b>{i%2?'Agent':'You'}</b> {message}</p>)}
      {!history.length && <p>Describe your video. I’ll ask about your audience before writing.</p>}
      <Button disabled={task.busy} onClick={()=>{messages([]);edits.reset(null);setText('');setTitle('');instruct('');files.replace([]);warn(false);setSample(undefined);}}>New chat</Button>
    </section>}
    {(look.clip || look.intro || look.captions) && <p>{[look.intro,look.captions,look.clip?.color].filter(Boolean).join(' · ')} <Button onClick={()=>style({})}>Clear style</Button></p>}
    {task.busy ? <div className="ag-busy"><span role="status">{progressText(task.progress, 'Working on it')}</span><Button variant="quiet" onClick={task.cancel}>Cancel</Button></div> : null}
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}{task.warning ? <Notice tone="warn">{task.warning}</Notice> : null}
    <div className="ag-note">{configured && <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={localOnly} onChange={e=>setLocalOnly(e.target.checked)}/>Keep my exact words and divide them into scenes locally</label>}{writes ? <><DataNote stage="script" /><p className="small muted">{source?.adapter.manifest.location==='browser'?'Free on this device. Review the draft for accuracy.':'The cost is not known before it runs, because script sources do not report a price.'}</p></>
      : sample && brief===sample.prompt && !files.attached ? <p className="small muted">Your example includes editable narration, titles and pictures. Review the storyboard below or replace the brief with your own script.</p>
      : <p className="small muted">Without a script source your own words become the scenes, and nothing is sent. <a href="#/settings?stage=script">Choose a script source</a></p>}
      {plan ? <p className="small muted">Making it again replaces the storyboard below, including your changes.</p> : null}</div>
    {avatarId && !avatar && <Button onClick={()=>setAvatarId(null)}>Clear unavailable avatar</Button>}
    {kitId && !kit && <Button onClick={()=>setKitId(null)}>Clear unavailable brand</Button>}
    {restoreWarning&&<Notice tone="warn">Only the text was restored. Open a saved draft or reattach your files before opening Studio.</Notice>}
    {plan ? <section className="ag-plan" aria-labelledby="ag-plan">
      <header><h2 id="ag-plan" tabIndex={-1}>Storyboard</h2><Button disabled={!edits.canUndo||task.busy} onClick={edits.undo}>Undo scene change</Button><Button disabled={!edits.canRedo||task.busy} onClick={edits.redo}>Redo scene change</Button><span>{plural(plan.length, 'scene')}{seconds ? `, about ${plural(seconds, 'second')}` : ''}</span></header>
      <label className="field"><span>Title</span><input className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <p className="small muted">{pictures?.adapter.image ?
        <>{pictures.adapter.manifest.name} · {quote(1)} per picture{missing.length>1?' · '+quote(missing.length)+' for '+missing.length+' missing pictures':''}. Recover completed pictures from Saved drafts.</>
        : <>To illustrate the storyboard, <a href="#/settings?stage=image">choose an image source</a>.</>}</p>
      <ol>{plan.map((r, i) => <li key={r.id}><div><b>Scene {i + 1}</b>
        <Popover menu label={`Actions for scene ${i+1}`} className="btn btn-quiet" trigger="•••" disabled={task.busy}>
          {close=><MenuItem onClick={()=>{close();split(i)}}>Split at cursor</MenuItem>}
        </Popover>
        <IconButton label={`Move scene ${i + 1} up`} disabled={task.busy || !i} onClick={() => move(i, -1)}><ArrowUp size={16} aria-hidden="true" /></IconButton><IconButton label={`Move scene ${i + 1} down`} disabled={task.busy || i === plan.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} aria-hidden="true" /></IconButton>
        <IconButton label={`Remove scene ${i + 1}`} disabled={task.busy || plan.length === 1} onClick={() => change(plan.filter((x) => x !== r), (plan[i + 1] ?? plan[i - 1])!.id)}><Trash2 size={16} aria-hidden="true" /></IconButton></div>
        {(r.picture || r.example) && <>{r.picture ? <Preview picture={r.picture}/> : <img width={130} src={showcase(r.example)?.image} alt="Example background"/>}
          <Button disabled={task.busy} onClick={()=>change(plan.map(v=>v===r?{...v,picture:undefined,example:undefined}:v),r.id)}>Remove picture</Button></>}
        {r.heading!==undefined && <label className="field"><span>Scene title</span><input className="input" disabled={task.busy} maxLength={100} value={r.heading} onChange={e=>setPlan(plan.map(v=>v===r?{...v,heading:e.target.value}:v),'heading'+r.id)}/></label>}
        {pictures?.adapter.image && <Button disabled={task.busy || !r.text.trim()} onClick={()=>void illustrate([r])}>{r.picture||r.example?'Replace picture':'Illustrate scene'}</Button>}
        <label className="field"><span>Use my picture</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={task.busy} onChange={e=>{
          const file=e.target.files?.[0]; e.target.value='';
          if(file) void task.run(async({signal})=>{
            const picture=await cleanPicture(file);
            signal.throwIfAborted();
            change(plan.map(v=>v===r?{...v,picture,example:undefined}:v),r.id);
          });
        }}/></label>
        <textarea disabled={task.busy} id={r.id} className="input" rows={3} maxLength={20_000} aria-label={`Script of scene ${i + 1}`} value={r.text} onChange={(e) => setPlan(plan.map((x) => (x === r ? { ...r, text: e.target.value } : x)),r.id)} /></li>)}</ol>
      <footer>{pictures?.adapter.image && <Button disabled={task.busy || !missing.length} onClick={()=>void illustrate(missing)}>Illustrate missing scenes</Button>}
      <Button disabled={task.busy} onClick={() => { const added = row(); change([...plan, added], added.id); }}><Plus size={16} aria-hidden="true" />Add a scene</Button><Button variant="primary" disabled={task.busy} onClick={() => void open()}>Open in the studio<ArrowRight size={16} aria-hidden="true" /></Button></footer>
    </section> : null}</div>
    <Rows onIdea={(idea) => { setText(idea); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); field.current?.focus({ preventScroll: true }); }} />
  </AppPage>;
}
