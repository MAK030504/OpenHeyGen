import { useState } from 'react';
import type { Aspect } from '@openheygen/contracts';
import { checkPermission, type StudioStore } from '@openheygen/studio-core';
import { dataUrl } from '../../editor/video-layer.ts';
import { useUrl } from '../../modules/common/files.tsx';
import { cleanPicture } from '../common/photo.ts';
import { exampleMotion } from './local-video-result.tsx';

interface Frame {
  blob: Blob;
  sourceId?: string;
  preparedForLocal: boolean;
}
export interface PhotoShot {
  prompt: string;
  model: number;
  frame?: Frame;
  ratio: Aspect;
  seconds: 3 | 4 | 5;
  seed: string;
  pin: boolean;
  resolution: string;
  duration: string;
}
export interface PhotoEdits {
  value: PhotoShot;
  patch: (fields: Partial<PhotoShot>) => void;
  blocked: boolean;
}

/** Studio and Creative keep their transient reference. The photo tool saves the same
 * prepared file in its document. Permission is always specific to this file and provider. */
export function useMotionInput(edits: PhotoEdits | undefined, onText: (text: string) => void) {
  const [temporary, setTemporary] = useState<Frame>();
  const [confirmed, confirm] = useState<Frame>();
  const frame = edits ? edits.value.frame : temporary;
  const preview = useUrl(frame?.blob);
  function choose(next?: Frame, example = false) {
    confirm(undefined);
    if (edits) edits.patch({frame: next, ...(example && {prompt: exampleMotion})});
    else {
      setTemporary(next);
      if (example) onText(exampleMotion);
    }
  }
  async function prepare(store: StudioStore, local: boolean, signal: AbortSignal) {
    if (!frame || confirmed !== frame || edits?.blocked) throw Error('Choose a photo and confirm permission first.');
    if (frame.sourceId) {
      const asset = await store.assets.get(frame.sourceId);
      if (asset?.kind !== 'image') throw Error('This picture was removed from Media. Choose another one.');
      for (const avatar of await store.avatars.list()) {
        if (avatar.photoAssetId === asset.id) await checkPermission(store, avatar, local ? 'use' : 'share');
      }
    }
    const blob = local && !frame.preparedForLocal ? await cleanPicture(frame.blob, {maxSide: 1120}) : frame.blob;
    if (local && blob.size > 4 * 1024 ** 2) throw Error('Choose a smaller picture. Each reference must be under 4 MB.');
    const data = await dataUrl(blob);
    signal.throwIfAborted();
    if (!local && data.length > 15 * 1024 ** 2) throw Error('Choose a smaller picture.');
    return data;
  }
  return {frame, preview, choose, prepare, rights: !!frame && confirmed === frame && !edits?.blocked,
    approve: (value: boolean) => confirm(value ? frame : undefined)};
}
