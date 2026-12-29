import { Button, Modal, Notice } from '@openheygen/ui-theme';
import type { StoredBoard } from '@openheygen/studio-core';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import type { Deck } from './outline.ts';
import { maximum } from './read.ts';

const prefix = 'slide-review:';
export function restoreReview(content: unknown): { deck: Deck; index: number } {
  const value = content as {deck?: Deck; index?:number};
  const deck = value?.deck;
  if (!deck || typeof deck.title!=='string' || !Array.isArray(deck.slides) ||
      !deck.slides.length || deck.slides.length > maximum ||
      deck.slides.some(s => !s || typeof s.script!=='string' || typeof s.heading!=='string' ||
        typeof s.body!=='string' || (s.audioAssetId !== undefined && typeof s.audioAssetId !== 'string') ||
        (s.picture && !(s.picture instanceof Blob)) || (s.page && !s.picture) ||
        (s.editable?.picture && !(s.editable.picture instanceof Blob)))) {
    throw Error('This saved copy could not be opened. Try another copy or import the original presentation.');
  }
  const index = value.index ?? 0;
  return { deck, index: Number.isInteger(index) && deck.slides[index] ? index : 0 };
}

/** Store original picture Blobs and each excluded slide alongside the review. */
export function SavedReviews({deck, index, onLoad, disabled}:{
  deck?:Deck; index:number; onLoad:(deck:Deck,index:number)=>void; disabled:boolean;
}) {
  const {store,toast} = useApp();
  const [items,list] = useState<StoredBoard[]>();
  const task = useTask();
  const busy = task.busy || disabled;
  const save = () => task.run(async () => {
    if (!deck) return;
    await store.storyboards.put({
      id:prefix+crypto.randomUUID(),createdAt:Date.now(),title:deck.title.trim()||'Untitled presentation',
      content:restoreReview({deck,index}),
    });
    toast('Saved a copy of the slides and narration in this browser.');
  });
  const browse = () => task.run(async ({signal}) => {
    const found = await store.storyboards.list();
    signal.throwIfAborted();
    list(found.filter(item=>item.id.startsWith(prefix)));
  });
  const remove = (id:string) => task.run(async () => {
    if (!confirm('Delete this saved presentation? Studio projects will stay unchanged.')) return;
    await store.storyboards.remove(id);
    list(all=>all?.filter(item=>item.id!==id));
  });
  return <div className="sl-controls">
    {deck && <Button disabled={busy} onClick={()=>void save()}>Save review</Button>}
    <Button disabled={busy} onClick={()=>void browse()}>Saved reviews</Button>
    {!items && task.error && <Notice tone="danger">{task.error}</Notice>}
    <Modal open={!!items} title="Saved reviews" onClose={()=>{task.cancel();list(undefined);}}>
      <div className="pg-stack">
        {deck && <p>Opening a copy replaces the current review. Save changes first.</p>}
        {items && !items.length && <p>No presentations saved in this browser yet.</p>}
        {items?.map(item=><div className="sl-controls" key={item.id}>
          <Button disabled={busy} onClick={()=>void task.run(async()=>{
            const saved = restoreReview(item.content);
            onLoad(saved.deck,saved.index);
            list(undefined);
          })}>Open {item.title}</Button>
          <small>{new Date(item.createdAt).toLocaleString()}</small>
          <Button disabled={busy} aria-label={'Delete '+item.title} onClick={()=>void remove(item.id)}>Delete</Button>
        </div>)}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
      </div>
    </Modal>
  </div>;
}
