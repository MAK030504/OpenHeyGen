import type { ImageElement, Project } from '@openheygen/contracts';
import { FRAME_SIZE } from '@openheygen/contracts';
import { FrameVideo, videoDefaults, type StudioStore } from '@openheygen/studio-core';

export async function videoLayer(
  store: StudioStore,
  project: Project,
  name: string,
  blob: Blob,
  existingId?: string,
): Promise<ImageElement> {
  const video = new FrameVideo(blob);
  try {
    if (!(await video.seek(0))) throw new Error('Cannot decode this clip. Try a WebM or MP4 file.');
    const canvas = document.createElement('canvas');
    canvas.width = video.el.videoWidth;
    canvas.height = video.el.videoHeight;
    canvas.getContext('2d')!.drawImage(video.el, 0, 0);
    const still = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create a poster.')))),
    );
    // MediaRecorder WebM can omit the duration. Ask the decoder for the last timestamp
    // after taking the first-frame poster. The browser clamps a seek beyond the end.
    if (!Number.isFinite(video.el.duration) && blob.type.startsWith('video/webm')) {
      await video.seek(86400);
    }
    const poster = await store.addAsset({ kind: 'image', blob: still, name: name + ' poster' });
    const clip = existingId ? { id: existingId } : await store.addAsset({ kind: 'video', blob, name });
    const frame = FRAME_SIZE[project.aspect];
    const ratio = ((canvas.width / canvas.height) * frame.height) / frame.width;
    const w = Math.min(1, ratio),
      h = Math.min(1, 1 / ratio);
    return {
      id: crypto.randomUUID(),
      type: 'image',
      name: name.slice(0, 40),
      assetId: poster.id,
      clipAssetId: clip.id,
      video: videoDefaults(video.el.duration),
      from: 0,
      to: 1,
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      w,
      h,
    };
  } finally {
    video.destroy();
  }
}

export function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
