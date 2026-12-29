import { strToU8, zipSync } from 'fflate';
import { useRef } from 'react';
import useUndo from 'use-undo';

/** Consecutive keystrokes in one field form one undo step. Blobs stay shared. */
export function useRevisions<T>(initial:T) {
  const [{present}, actions] = useUndo(initial, {useCheckpoints:true});
  const field = useRef('');
  const set = (value:T, name='') => {
    actions.set(value, !name || field.current !== name);
    field.current = name;
  };
  return {
    value:present, set, canUndo:actions.canUndo, canRedo:actions.canRedo,
    reset(value:T) { field.current=''; actions.reset(value); },
    undo() { field.current=''; actions.undo(); },
    redo() { field.current=''; actions.redo(); },
  };
}

/** The readable script and original attachments accompany the full draft settings.
 * Generate paths instead of trusting filenames from a user. Never pass app credentials. */
export async function draftArchive(draft:object, script:string, signal:AbortSignal) {
  const blobs = new Map<Blob,string>();
  const json = JSON.stringify(draft, (_name,value) => {
    if (!(value instanceof Blob)) return value;
    if (!blobs.has(value)) {
      const ext = value.type === 'image/jpeg' ? 'jpg' : value.type === 'image/png' ? 'png' : value.type === 'image/webp' ? 'webp' : 'bin';
      blobs.set(value,'media/'+(blobs.size+1)+'.'+ext);
    }
    return {file:blobs.get(value), type:value.type};
  }, 2);
  const entries: Record<string,Uint8Array> = { 'draft.json':strToU8(json), 'script.txt':strToU8(script) };
  if ([...blobs.keys()].reduce((sum,b)=>sum+b.size,0) > 120_000_000) throw Error('The draft has more than 120 MB of pictures. Remove some before downloading.');
  for (const [blob,path] of blobs) {
    signal.throwIfAborted();
    entries[path] = new Uint8Array(await blob.arrayBuffer());
  }
  signal.throwIfAborted();
  return new Blob([zipSync(entries,{level:0}).buffer as ArrayBuffer],{type:'application/zip'});
}
