import type { Aspect, Asset } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { videoLayer } from '../../editor/video-layer.ts';
import { inspect, useUrl } from '../../modules/common/files.tsx';
import { mediaTimes } from '../../modules/common/media-times.ts';
import { useApp } from '../../services.tsx';
import { fileName } from '../common/format.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { useTask } from '../common/use-task.ts';
import { examplePicture } from '../../modules/common/example-picture.ts';

export const examplePhoto = './showcase/hero-ocean.avif';
export const exampleMotion = 'A jellyfish pulses its bell and glides upwards through drifting specks of light.';

export async function readExamplePhoto(signal: AbortSignal) {
  return examplePicture(examplePhoto, signal).catch(() => {
    signal.throwIfAborted();
    throw Error('The sample picture could not open. Choose a photo from your device.');
  });
}

export async function saveShot(
  store: StudioStore, blob: Blob, title: string, aspect: Aspect, seconds: number, signal: AbortSignal,
) {
  signal.throwIfAborted();
  const name = title.trim().slice(0, 60);
  const video = await inspect(blob, name);
  const expected = aspect === '16:9' ? 16 / 9 : aspect === '9:16' ? 9 / 16 : 1;
  // Allow codec rounding and sub-second differences in the container clock.
  if (Math.abs(video.width / video.height / expected - 1) > 0.04 || Math.abs(video.seconds - seconds) > 0.6)
    throw Error('The video came back with a different length or shape. Check the model and your settings.');
  signal.throwIfAborted();
  const asset: Asset = {
    id: crypto.randomUUID(), createdAt: Date.now(),
    kind: 'video', name, blob, width: video.width, height: video.height,
    durationSec: video.seconds, creative: { kind: 'video', aspect },
  };
  await store.assets.put(asset);
  return asset;
}

export async function openShot(store: StudioStore, asset: Asset, signal: AbortSignal, includeAudio?: boolean) {
  if (asset.kind !== 'video' || !await store.assets.get(asset.id))
    throw Error('This clip is no longer in Media. Import it again to edit it.');
  const ratio = (asset.width ?? 16) / (asset.height ?? 9);
  const aspect = asset.creative?.aspect ?? (ratio > 1.3 ? '16:9' : ratio < 0.78 ? '9:16' : '1:1');
  const project = draftProject({ title: asset.name, aspect });
  const layer = await videoLayer(store, project, asset.name, asset.blob, asset.id);
  try {
    signal.throwIfAborted();
    if (!layer.video) throw Error('The clip length is missing. Try another video.');
    const audible = includeAudio ?? (await mediaTimes(await asset.blob.arrayBuffer())).hasAudio;
    signal.throwIfAborted();
    if (audible) layer.video.volume = 1;
    const scene = project.scenes[0]!;
    scene.elements.push(layer);
    scene.silentDurationSec = layer.video.durationSec;
    await openNew(store, project);
  } catch (err) {
    // Only the new poster belongs to this draft. Leave the source in Media.
    await store.assets.remove(layer.assetId);
    throw err;
  }
}

export type InsertShot = (asset: Asset, signal: AbortSignal) => Promise<void>;
export function ShotResult({ asset, busy, insert }: { asset: Asset; busy: boolean; insert?: InsertShot }) {
  const { store } = useApp();
  const url = useUrl(asset.blob);
  const edit = useTask();
  return <div className="cr-shot-result">
    {url && <>
      <video controls playsInline src={url}/>
      <p>Saved in Media · {asset.durationSec?.toFixed(1)} s</p>
      <a href={url} download={fileName(asset.name, asset.blob.type.startsWith('video/webm') ? 'webm' : 'mp4')}>Download video</a>
      <Button disabled={busy || edit.busy} onClick={() => void edit.run(({ signal }) =>
          insert ? insert(asset, signal) : openShot(store, asset, signal))}>
        {insert ? 'Add to current scene' : 'Edit as B-roll in Studio'}
      </Button>
    </>}
    {edit.error && <Notice tone="danger">{edit.error}</Notice>}
  </div>;
}
