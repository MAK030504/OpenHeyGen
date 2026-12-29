import type { Aspect, VoiceChoice } from '@openheygen/contracts';
import type { StoredBoard } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { History, Save } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import type { Attachment } from '../common/attachments.tsx';
import { titleFrom } from '../common/script-text.ts';
import { draftArchive } from './authoring.ts';
import { download, fileName } from '../common/format.ts';
import { useTask } from '../common/use-task.ts';
import { showcase, type StoryRow } from '../landing/showcase.ts';
import { STYLES, type PlanRequest } from './brief.ts';
import type { Style } from './style.ts';

export interface Storyboard {
  version:1;
  text:string; title:string; instructions:string; avatarId:string|null; voice:VoiceChoice|null; kitId:string|null;
  aspect:Aspect|null; choices:Omit<PlanRequest,'text'>; localOnly:boolean;
  chat:boolean; messages:string[]; look:Style; film:boolean;
  rows:StoryRow[]; files:Attachment[];
}
const text = (value:unknown):value is string=>typeof value==='string';
const nullable = (value:unknown)=>value===null || text(value);
export function checkedBoard(input:unknown):Storyboard {
  const b = input as Storyboard;
  if (b?.version!==1 || !text(b.text) || !text(b.title) || !text(b.instructions) || !nullable(b.avatarId) || !nullable(b.kitId)
    || ![null,'16:9','9:16','1:1'].includes(b.aspect)
    || ![b.chat,b.localOnly,b.film].every(v=>typeof v==='boolean')
    || !Number.isFinite(b.choices?.seconds) || !STYLES.some(s=>s.id===b.choices.style)
    || !b.look || typeof b.look!=='object' || (b.look.clip && (!/^#[a-f0-9]{6}$/i.test(b.look.clip.color) || !Number.isFinite(b.look.clip.seconds)))
    || (b.voice!==null && !(text(b.voice?.providerId) && text(b.voice.voiceId) && text(b.voice.name) && Number.isFinite(b.voice.speed) && Number.isFinite(b.voice.volume)))
    || !Array.isArray(b.messages) || !b.messages.every(text)
    || !Array.isArray(b.rows) || !b.rows.every(r=>text(r?.id) && text(r.text) && (r.heading===undefined || text(r.heading))
      && (!r.picture || r.picture instanceof Blob) && (!r.example || !!showcase(r.example)))
    || !Array.isArray(b.files) || !b.files.every(f=>text(f?.id) && text(f.name) &&
      ('picture' in f ? f.picture instanceof Blob : Array.isArray(f.scripts) && f.scripts.every(text)))) {
    throw Error('That draft cannot be opened by this version. Choose another draft.');
  }
  return b;
}

export function BoardHistory({board,restore,disabled}:{
  board:Storyboard;restore:(board:Storyboard)=>void;disabled:boolean;
}) {
  const {store,toast}=useApp();
  const [open,show]=useState(false);
  const [saved,list]=useState<StoredBoard[]>([]);
  const task=useTask();
  const busy=disabled || task.busy;
  const close=()=>{show(false);list([]);task.cancel();};
  const save=()=>task.run(async()=>{
    const title=board.title.trim() || titleFrom(board.text || board.messages[0] || board.rows[0]?.text || board.files[0]?.name || 'New storyboard');
    await store.storyboards.put({id:crypto.randomUUID(),createdAt:Date.now(),title,content:checkedBoard(board)});
    toast('Saved a copy in this browser.');
  });
  const exportDraft=()=>task.run(async({signal})=>{
    const draft=checkedBoard(board);
    const images=new Map<string,Blob>();
    const rows=[];
    for (const row of draft.rows) {
      const sample=showcase(row.example);
      if (sample && !row.picture && !images.has(sample.id)) {
        const response=await fetch(sample.image,{signal});
        if (!response.ok) throw Error('An example picture is unavailable. Reload or replace the picture.');
        images.set(sample.id,await response.blob());
      }
      rows.push({...row,picture:row.picture ?? images.get(row.example ?? '')});
    }
    const zip=await draftArchive({...draft,rows},rows.map(r=>r.text).join('\n\n') || draft.text,signal);
    download(zip,fileName(draft.title || 'storyboard','zip'));
  });
  const browse=()=>task.run(async({signal})=>{
    const entries=(await store.storyboards.list()).filter(item=>!item.id.includes(':'));
    if (!signal.aborted) {list(entries);show(true);}
  });
  const remove=(item:StoredBoard)=>task.run(async()=>{
    if (!confirm('Delete this saved draft and its attachments? Studio projects will stay unchanged.')) return;
    await store.storyboards.remove(item.id);
    list(current=>current.filter(v=>v.id!==item.id));
  });
  const load=(entry:StoredBoard)=>task.run(async()=>{
    const saved=checkedBoard(entry.content);
    restore(saved);
    close();
  });
  const empty=!board.text.trim() && !board.files.length && !board.messages.length && !board.rows.length;
  return <div className="ag-history">
    <Button disabled={busy || empty} onClick={()=>void save()}><Save size={16}/>Save draft</Button>
    <Button disabled={busy} onClick={()=>void browse()}><History size={16}/>Saved drafts</Button>
    <Button disabled={busy || empty} onClick={()=>void exportDraft()}>Download storyboard</Button>
    <small>Save a copy with attachments on this device.</small>
    {!open && task.error && <Notice tone="warn">{task.error}</Notice>}
    <Modal open={open} onClose={close} title="Saved drafts">
      <p>Opening a draft replaces your current work here. It leaves saved copies unchanged.</p>
      {!saved.length && <p>No saved drafts yet.</p>}
      {task.error && <Notice tone="warn">{task.error}</Notice>}
      <div className="ag-history-list">{saved.map(item=>
        <article key={item.id}>
          <div><b>{item.title}</b><small>{new Date(item.createdAt).toLocaleString()}</small></div>
          <Button disabled={busy} aria-label={'Open draft '+item.title} onClick={()=>void load(item)}>Open</Button>
          <Button variant="quiet" disabled={busy} aria-label={'Delete draft '+item.title} onClick={()=>void remove(item)}>Delete</Button>
        </article>)}</div>
    </Modal>
  </div>;
}
