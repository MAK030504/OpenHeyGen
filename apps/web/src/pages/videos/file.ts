import type { ExportedVideo, Project } from '@openheygen/contracts';
import { checkReferences, references, buildSrt, decodeAudio, encodeWav, type RenderResult, type StudioStore } from '@openheygen/studio-core';
import { download, fileName } from '../common/format.ts';

export const extension = (mime: string) => (mime.includes('mp4') ? 'mp4' : mime.includes('webm') ? 'webm' : 'video');
export async function videoBlob(store: StudioStore, v: ExportedVideo): Promise<Blob> {
  if (v.permissions) await checkReferences(store, v.permissions);
  const asset = await store.assets.get(v.assetId);
  if (!asset) throw new Error('This video file is no longer in the browser. Open its project and export it again.');
  return asset.blob;
}
export async function saveVideo(store: StudioStore, v: ExportedVideo): Promise<void> {
  download(await videoBlob(store,v), fileName(v.title, extension(v.mimeType)));
}

export async function saveAudio(store: StudioStore, v: ExportedVideo, signal: AbortSignal) {
  const blob = await videoBlob(store, v);
  signal.throwIfAborted();
  const audio = await decodeAudio(blob).catch(() => {
    throw new Error('The browser could not read the soundtrack. Download the video to keep the original file.');
  });
  signal.throwIfAborted();
  if (!audio.samples.length) throw new Error('This video has no soundtrack.');
  download(encodeWav(audio), fileName(v.title, 'wav'));
}

export async function saveFrame(video: HTMLVideoElement | null, title: string, signal: AbortSignal) {
  if (!video?.videoWidth || !video.videoHeight || video.readyState < 2 || video.seeking)
    throw new Error('Pause on a frame when the video is ready, then try again.');
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not capture the frame in this browser.');
  context.drawImage(video, 0, 0);
  const file = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,'image/png'));
  signal.throwIfAborted();
  if (!file) throw new Error('Could not save this frame. Choose another frame and try again.');
  download(file, fileName(title + ' thumbnail', 'png'));
}

/** Freeze timed text with this version, even when burn-in is off. */
export async function storeVideo(store: StudioStore, project: Project, result: RenderResult, id: string = crypto.randomUUID(), cutPermissions?: ExportedVideo['permissions']): Promise<ExportedVideo> {
  const { blob, mimeType, durationSec } = result;
  const burned = project.captions.enabled && project.captions.burnIn !== false;
  // A timeline cut may have moved, stretched or removed any of the original words.
  const subtitles = cutPermissions ? { srt: '', vtt: '' } : {
    srt: buildSrt(project), vtt: buildSrt(project,true),
    ...(burned && project.captions.y >= .5 ? { linePercent: 16 } : {}),
  };
  const asset = await store.addAsset({kind:'video',name:fileName(project.title,extension(mimeType)),blob});
  const data = {
    id, projectId: project.id, permissions: cutPermissions ?? references(project), assetId: asset.id, title: project.title,
    mimeType, durationSec, createdAt: Date.now(), subtitles,
  };
  try {
    await store.exports.put(data);
    return data;
  } catch (error) {
    // If the list is full, avoid leaving a large file with no entry to retrieve it.
    await store.assets.remove(asset.id);
    throw error;
  }
}
