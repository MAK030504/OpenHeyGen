import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { clear } from 'idb-keyval';
import { Button } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { createStore, del, get, keys, set } from './vendor/idb-keyval.ts';
import useUndo, { type Actions } from './vendor/use-undo.ts';
import historyCredit from './vendor/use-undo.LICENSE.txt?url';
import storageCredit from './vendor/idb-keyval.LICENSE.txt?url';

const drafts = createStore('openheygen-media-v1','drafts');
export const clearMediaDrafts = () => clear(drafts);

/** One patch per gesture. Keep blobs by reference until the user explicitly saves. */
export function useEdits<T extends object>(initial:T) {
  const [{present:value}, {set, ...controls}] = useUndo(initial,{useCheckpoints:true});
  const gesture=useRef('');
  const finishGesture=()=>{gesture.current='';};
  return {
    value, ...controls, finishGesture,
    patch(fields:Partial<T>,key='') {
      set({...value,...fields}, !key || gesture.current!==key);
      gesture.current=key;
    },
    undo(){finishGesture();controls.undo();},
    redo(){finishGesture();controls.redo();},
    reset(value:T){finishGesture();controls.reset(value);},
  };
}

type Controls = Pick<Actions<unknown>,'canUndo'|'canRedo'|'undo'|'redo'>;
export function EditBar({edits,id,data,snapshot,disabled,onChange,onSaving,closeTo}:{
  edits:Controls; id?:string; data?:unknown; snapshot?:()=>unknown; disabled?:boolean; onChange?:()=>void;
  onSaving?:(saving:boolean)=>void; closeTo?:string;
}) {
  const {toast}=useApp();
  const [saving,busy]=useState(false);
  const readDraft = snapshot ?? (data === undefined ? undefined : () => data);
  const save=async(close=false)=>{
    if (!id || !readDraft || saving || disabled) return;
    const route=location.hash;
    busy(true);
    onSaving?.(true);
    try {
      await set(id,readDraft(),drafts);
      window.dispatchEvent(new Event('media-draft'));
      toast('Draft saved in this browser.');
      if (close && closeTo && group.current && location.hash===route) location.hash=closeTo;
    } catch {toast('Could not save the draft. Free up storage and try again.');}
    finally {busy(false);onSaving?.(false);}
  };
  const group=useRef<HTMLDivElement>(null);
  const keydown=useEffectEvent((event:KeyboardEvent)=>{
    if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    const key=event.key.toLowerCase();
    if (!['s','y','z'].includes(key) || (key==='s' && !id)) return;
    if (key!=='s' && event.target instanceof HTMLInputElement && ['password','url'].includes(event.target.type)) return;
    const modal=group.current?.closest('[role=dialog],dialog');
    if (modal ? !modal.contains(event.target as Node) : document.querySelector('[role=dialog][aria-modal=true],dialog[open]')) return;
    event.preventDefault();
    event.stopPropagation();
    if (disabled || saving) return;
    if (key==='s') void save();
    else {
      if (key==='y' || event.shiftKey) edits.redo();
      else edits.undo();
      onChange?.();
    }
  });
  useEffect(()=>{
    window.addEventListener('keydown',keydown,true);
    return ()=>window.removeEventListener('keydown',keydown,true);
  },[]);
  return <div ref={group} role="group" aria-label="Edit history" style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center',marginBlock:12}}>
    <Button disabled={disabled||saving||!edits.canUndo} onClick={()=>{edits.undo();onChange?.();}}>Undo</Button>
    <Button disabled={disabled||saving||!edits.canRedo} onClick={()=>{edits.redo();onChange?.();}}>Redo</Button>
    {id && readDraft && <Button disabled={disabled||saving} onClick={()=>void save()}>{saving?'Saving…':'Save draft'}</Button>}
    {id && readDraft && closeTo && <Button disabled={disabled||saving} onClick={()=>void save(true)}>Save and close</Button>}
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
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    const check=async()=>{
      try {
        const list=await keys(drafts);
        if (active) {show(list.includes(id));setFailed(false);}
      } catch {
        if (active) setFailed(true);
      }
    };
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
  if (failed) return <p role="alert">Could not read saved drafts. Allow storage for this site and reload to try again.</p>;
  return available ? <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBlock:10}}>
    <Button disabled={disabled||busy} onClick={()=>void open()}>Open saved draft</Button>
    <Button disabled={disabled||busy} onClick={()=>{
      if (confirm('Delete this saved draft from this browser?')) void removeEdit(id).catch(()=>toast('Could not delete the draft. Try again.'));
    }}>Delete draft</Button>
  </div> : null;
}
