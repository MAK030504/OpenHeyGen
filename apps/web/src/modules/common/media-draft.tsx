import { useEffect, useEffectEvent, useRef } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import type { useToolDraft } from '../../pages/common/tool-draft.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { useFile, videos, type Media } from './files.tsx';

export type MediaDraft<T> = ReturnType<typeof useToolDraft<T>>;

export function DraftBar<T>({ draft, locked, snapshot, embedded, closeTo, savedMessage = 'Saved in this browser' }: {
  draft: MediaDraft<T>;
  locked?: boolean;
  snapshot?: () => T;
  embedded?: boolean;
  closeTo?: string;
  savedMessage?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const disabled = !draft.ready || locked || draft.saving;
  const save = async (action: 'save' | 'clear' | 'close' = 'save') => {
    if (disabled) return;
    if (action === 'clear') {
      if (confirm('Clear this draft and its saved copy from this browser? Your original file stays untouched.')) await draft.clear();
      return;
    }
    const route = location.hash;
    if (await draft.save(snapshot?.()) && action === 'close' && closeTo && location.hash === route && ref.current)
      location.hash = closeTo;
  };
  const keydown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    if (event.key.toLowerCase() !== 's' && event.target instanceof HTMLInputElement && ['password','url'].includes(event.target.type)) return;
    const parent = ref.current?.closest('[role=dialog],dialog');
    if (parent ? !parent.contains(event.target as Node) : document.querySelector('[role=dialog][aria-modal=true],dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (!['s','z','y'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    if (key === 's') void save();
    else if (key === 'y' || event.shiftKey) draft.redo();
    else draft.undo();
  });
  useEffect(() => {
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, []);
  return <div ref={ref} role="group" aria-label="Edit history" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',margin:'12px 0'}}>
    <Button disabled={disabled || !draft.canUndo} onClick={draft.undo}>Undo</Button>
    <Button disabled={disabled || !draft.canRedo} onClick={draft.redo}>Redo</Button>
    <Button disabled={disabled} onClick={() => void save()}>Save draft</Button>
    {closeTo && <Button disabled={disabled} onClick={() => void save('close')}>Save and close</Button>}
    <Button disabled={disabled} onClick={() => void save('clear')}>Clear draft</Button>
    <small role="status">{draft.saving ? 'Saving…' : draft.saved ? savedMessage :
      embedded ? 'Save edits for this recording.' : 'Save to reopen this file and its edits in this browser.'}</small>
    {draft.error && <Notice tone="danger">{draft.error}</Notice>}
  </div>;
}

/** Only a verified selection enters the document. Undo and reload can restore a different Blob. */
export function useVideoInput(onSelect: (media: Media) => void, accept = videos) {
  const picker = useFile(accept);
  const select = useEffectEvent((media: Media) => {
    onSelect(media);
    picker.reset();
  });
  useEffect(() => {
    if (picker.media) select(picker.media);
  }, [picker.media]);
  return picker;
}

export function Example({ audio = false, load }: {
  audio?: boolean;
  load: (blob: Blob, name: string) => unknown;
}) {
  const task = useTask();
  return <>
    <Button disabled={task.busy} onClick={() => void task.run(async ({signal}) => {
      const res = await fetch(audio ? './showcase/speech.wav' : './showcase/seaside.mp4', {signal});
      if (!res.ok) throw Error('The example could not load. Try again or choose your own file.');
      const blob = await res.blob();
      signal.throwIfAborted();
      await load(blob, audio ? 'Example narration.wav' : 'Example presenter.mp4');
    })}>{task.busy ? 'Opening…' : audio ? 'Try an example recording' : 'Try an example video'}</Button>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </>;
}
