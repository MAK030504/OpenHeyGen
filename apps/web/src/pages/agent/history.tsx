import type { StoredBoard } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { History, Save } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { titleFrom } from '../common/script-text.ts';
import { draftArchive } from './authoring.ts';
import { download, fileName } from '../common/format.ts';
import { useTask } from '../common/use-task.ts';
import { showcase } from '../landing/showcase.ts';
import { checkedBoard, type Storyboard } from './board.ts';
import { Picture } from './scenes.tsx';
export { checkedBoard, type Storyboard } from './board.ts';

function Comparison({current, saved}: {current: Storyboard; saved: Storyboard}) {
  const [index, seek] = useState(0);
  const count = Math.max(current.rows.length, saved.rows.length);
  return <>
    {count > 0 && <div className="ag-revisions">
      <Button disabled={!index} onClick={() => seek(index - 1)}>Previous</Button>
      <span>Scene {index + 1} of {count}</span>
      <Button disabled={index + 1 >= count} onClick={() => seek(index + 1)}>Next</Button>
    </div>}
    <div className="ag-compare">
      {[current, saved].map((version, i) => {
        const row = version.rows[index];
        return <section key={i}>
          <b>{i ? 'Saved draft' : 'Current work'}</b>
          <p>{version.title || version.text || version.messages[0]}</p>
          <small>{version.aspect ?? 'Auto'} · {version.rows.length} scenes · {version.voice?.name ?? 'Auto voice'}</small>
          {row ? <>
            <Picture row={row} />
            {row.heading && <strong>{row.heading}</strong>}
            <p>{row.text}</p>
            {row.visual && <small>{row.visual}</small>}
          </> : count > 0 && <p>No scene here.</p>}
        </section>;
      })}
    </div>
  </>;
}

export function BoardHistory({board,restore,disabled}:{
  board:Storyboard;restore:(board:Storyboard)=>void;disabled:boolean;
}) {
  const {store,toast}=useApp();
  const [open,show]=useState(false);
  const [saved,list]=useState<StoredBoard[]>([]);
  const [comparison,compare]=useState<Storyboard>();
  const task=useTask();
  const busy=disabled || task.busy;
  const close=()=>{show(false);list([]);compare(undefined);task.cancel();};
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
    const script=rows.map(r=>r.text).join('\n\n') || [draft.text,...draft.files.flatMap(f=>'scripts' in f ? f.scripts : [])].join('\n\n').trim();
    const zip=await draftArchive({...draft,rows},script,signal);
    signal.throwIfAborted();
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
    <small>Saved drafts include your files and settings on this device.</small>
    {!open && task.error && <Notice tone="warn">{task.error}</Notice>}
    <Modal open={open} onClose={close} title="Saved drafts" width={700}>
      <p>Opening a draft replaces your current work here. It leaves saved copies unchanged.</p>
      {!saved.length && <p>No saved drafts yet.</p>}
      {task.error && <Notice tone="warn">{task.error}</Notice>}
      {comparison ? <>
        <Comparison current={board} saved={comparison}/>
        <div className="ag-revisions">
          <Button onClick={()=>compare(undefined)}>Back to drafts</Button>
          <Button variant="primary" onClick={()=>{restore(comparison); close();}}>Open this draft</Button>
        </div>
      </> : <div className="ag-history-list">{saved.map(item=>
        <article key={item.id}>
          <div><b>{item.title}</b><small>{new Date(item.createdAt).toLocaleString()}</small></div>
          <Button disabled={busy} aria-label={'Compare draft '+item.title} onClick={()=>void task.run(async()=>compare(checkedBoard(item.content)))}>Compare</Button>
          <Button disabled={busy} aria-label={'Open draft '+item.title} onClick={()=>void load(item)}>Open</Button>
          <Button variant="quiet" disabled={busy} aria-label={'Delete draft '+item.title} onClick={()=>void remove(item)}>Delete</Button>
        </article>)}</div>}
    </Modal>
  </div>;
}
