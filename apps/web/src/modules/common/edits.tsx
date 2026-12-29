import { useEffect, useState } from 'react';
import { Button } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { createStore, del, get, keys, set } from './vendor/idb-keyval.ts';
import useUndo, { type Actions } from './vendor/use-undo.ts';
import historyCredit from './vendor/use-undo.LICENSE.txt?url';
import storageCredit from './vendor/idb-keyval.LICENSE.txt?url';

const drafts = createStore('openheygen-media-v1','drafts');

/** One patch per gesture. Keep blobs by reference until the user explicitly saves. */
export function useEdits<T extends object>(initial:T) {
  const [{present:value}, {set, ...controls}] = useUndo(initial);
  return {value, patch:(fields:Partial<T>)=>set({...value,...fields}), ...controls};
}

type Controls = Pick<Actions<unknown>,'canUndo'|'canRedo'|'undo'|'redo'>;
export function EditBar({edits,id,data,disabled,onChange}:{
  edits:Controls; id?:string; data?:unknown; disabled?:boolean; onChange?:()=>void;
}) {
  const {toast}=useApp();
  const [saving,busy]=useState(false);
  const save=async()=>{
    if (!id || data===undefined) return;
    busy(true);
    try {
      await set(id,data,drafts);
      window.dispatchEvent(new Event('media-draft'));
      toast('Draft saved in this browser.');
    } catch {toast('Could not save the draft. Free up storage and try again.');}
    finally {busy(false);}
  };
  return <div role="group" aria-label="Edit history" style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center',marginBlock:12}}>
    <Button disabled={disabled||!edits.canUndo} onClick={()=>{edits.undo();onChange?.();}}>Undo</Button>
    <Button disabled={disabled||!edits.canRedo} onClick={()=>{edits.redo();onChange?.();}}>Redo</Button>
    {id && data!==undefined && <Button disabled={disabled||saving} onClick={()=>void save()}>{saving?'Saving…':'Save draft'}</Button>}
    <details><summary>Credits</summary>
      <a href={historyCredit} download="use-undo.LICENSE.txt">use-undo</a> · <a href={storageCredit} download="idb-keyval.LICENSE.txt">idb-keyval</a>
    </details>
  </div>;
}

export async function removeEdit(id:string) {
  await del(id,drafts);
  window.dispatchEvent(new Event('media-draft'));
}

/** A tool owns one local draft. Check keys only so large videos stay on disk until requested. */
export function OpenEdit<T>({id,load,disabled}:{id:string; load:(data:T)=>void | Promise<void>; disabled?:boolean}) {
  const {toast}=useApp();
  const [available,show]=useState(false),[busy,wait]=useState(false);
  useEffect(()=>{
    let active=true;
    const check=()=>void keys(drafts).then(list=>{if (active) show(list.includes(id));}).catch(()=>{});
    check();
    window.addEventListener('media-draft',check);
    return ()=>{active=false;window.removeEventListener('media-draft',check);};
  },[id]);
  const open=async()=>{
    wait(true);
    try {
      const data = await get<T>(id,drafts);
      if (data===undefined) throw Error();
      await load(data);
    } catch {toast('Could not reopen this draft. Select the original file again.');}
    finally {wait(false);}
  };
  return available ? <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBlock:10}}>
    <Button disabled={disabled||busy} onClick={()=>void open()}>Open saved draft</Button>
    <Button disabled={disabled||busy} onClick={()=>{
      if (confirm('Delete this saved draft from this browser?')) void removeEdit(id).catch(()=>toast('Could not delete the draft. Try again.'));
    }}>Delete draft</Button>
  </div> : null;
}
