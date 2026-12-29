import type { ExportedVideo, Project } from '@openheygen/contracts';
import { buildSrt, type RenderResult, type StudioStore } from '@openheygen/studio-core';
import { download, fileName } from '../common/format.ts';

export const extension = (mime: string) => (mime.includes('mp4') ? 'mp4' : mime.includes('webm') ? 'webm' : 'video');
export async function saveVideo(store: StudioStore, v: ExportedVideo): Promise<void> {
  const asset = await store.assets.get(v.assetId);
  if (!asset) throw new Error('This video file is no longer in the browser. Open its project and export it again.');
  download(asset.blob, fileName(v.title, extension(v.mimeType)));
}

/** Freeze timed text with this version, even when burn-in is off. */
export async function storeVideo(store: StudioStore, project: Project, result: RenderResult): Promise<ExportedVideo> {
  const { blob, mimeType, durationSec } = result;
  const subtitles = { srt: buildSrt(project), vtt: buildSrt(project,true) };
  const asset = await store.addAsset({kind:'video',name:fileName(project.title,extension(mimeType)),blob});
  const data = {
    id: crypto.randomUUID(), projectId: project.id, assetId: asset.id, title: project.title,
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
