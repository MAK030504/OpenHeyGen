import { useState } from 'react';
import type { Asset } from '@openheygen/contracts';
import { Button, Notice } from '@openheygen/ui-theme';
import { useUrl, type Media } from '../../modules/common/files.tsx';
import { inputTracks } from '../../modules/common/media-input.ts';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { openShot } from '../creative/local-video-result.tsx';

export function ClipResult({ result, busy, exported = false }: {
  result: Media & { hasAudio?: boolean };
  busy: boolean;
  exported?: boolean;
}) {
  const {store} = useApp();
  const url = useUrl(result.blob);
  const task = useTask();
  const [saved, remember] = useState<Asset>();
  const extension = result.blob.type.startsWith('video/mp4') ? '.mp4' : result.blob.type.startsWith('video/quicktime') ? '.mov' : '.webm';
  const name = result.name + extension;
  const save = (edit: boolean) => task.run(async ({signal}) => {
    let asset = saved && await store.assets.get(saved.id);
    signal.throwIfAborted();
    if (!asset) {
      // Media and Recent results reopen the stored asset without this screen's dimensions.
      asset = {
        id: crypto.randomUUID(), createdAt: Date.now(), kind: 'video', name, blob: result.blob,
        width: result.width, height: result.height, durationSec: result.seconds, creative: {kind: 'video'},
      };
      await store.assets.put(asset);
      remember(asset);
    }
    if (edit) {
      const audible = result.hasAudio ?? !!(await inputTracks(result, signal)).audio;
      signal.throwIfAborted();
      await openShot(store, asset, signal, audible);
    }
  });
  return <section className={exported ? 'mg-result' : 'pt-result'}>
    <h2>{exported ? 'Last export' : 'Last result'} · {result.name}</h2>
    <video src={url || undefined} controls playsInline/>
    <div className="ht-actions">
      {url && <a className="btn" href={url} download={name}>Download</a>}
      <Button disabled={busy || task.busy || !!saved} onClick={() => void save(false)}>{saved ? 'Saved' : 'Save to library'}</Button>
      <Button disabled={busy || task.busy} onClick={() => void save(true)}>
        {exported ? 'Open exported clip in Studio' : 'Edit in Studio'}
      </Button>
    </div>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </section>;
}
