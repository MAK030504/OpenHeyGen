import { useState } from 'react';
import { hasConsent } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { Permissions } from '../avatars/permissions.tsx';
import { useTask } from '../common/use-task.ts';
import { checkAudioSource, type AudioSource } from './quick-video.ts';

export function RecordingLibrary({ close, choose }: {
  close: () => void;
  choose: (file: File, signal: AbortSignal, source: AudioSource) => Promise<void>;
}) {
  const { store } = useApp();
  const task = useTask();
  const [review, setReview] = useState(false);
  const recordings = useCollection('assets')?.filter(a => a.kind === 'audio' && !a.sound && a.creative?.kind !== 'music');
  if (review) return <Permissions close={() => setReview(false)} />;
  return <Modal open title="Recordings in Media" onClose={close}>
    <div className="mg-list">
      {!recordings ? <p role="status">Opening Media…</p> : recordings.length === 0 ?
        <p>No recordings saved here yet. Upload a recording or record your voice.</p> :
        recordings.map(asset => {
          const blocked = asset.consent && !hasConsent(asset);
          return <Button key={asset.id} disabled={task.busy || blocked} onClick={() => void task.run(async ({ signal }) => {
            const { id, createdAt, consent, blob, name } = asset;
            const source = { id, createdAt, consent };
            await checkAudioSource(store, source);
            signal.throwIfAborted();
            await choose(new File([blob], name, { type: blob.type }), signal, source);
            close();
          })}>{asset.name}{blocked && ' · Review permission'}</Button>;
        })}
      {recordings?.some(a => a.consent) &&
        <Button disabled={task.busy} onClick={() => setReview(true)}>Review recording permissions</Button>}
      {task.busy && <p role="status">Opening recording…</p>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
    </div>
  </Modal>;
}
