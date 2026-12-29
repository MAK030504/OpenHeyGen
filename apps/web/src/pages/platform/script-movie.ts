import { FRAME_SIZE, type Aspect, type Project } from '@openheygen/contracts';
import { assetKey, buildTimeline, drawFrame, loadFrameFonts, sceneDuration, type StudioStore } from '@openheygen/studio-core';
import { movie } from '../../modules/common/convert.ts';
import type { Media } from '../../modules/common/files.tsx';
import { applyStyle } from '../agent/style.ts';
import { cleanPicture } from '../common/photo.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { parseScript, titleFrom } from '../common/script-text.ts';

export interface ScriptDraft {
  text: string;
  aspect: Aspect;
  style: string;
  example: number;
  picture?: Media;
  time: number;
  seconds: number;
}

const background = 'script-picture';
export function scriptProject(draft: ScriptDraft) {
  const scripts = parseScript(draft.text);
  if (!scripts.length || scripts.length > 1000) return null;
  const project = draftProject({ title: titleFrom(scripts[0]!), aspect: draft.aspect, scripts });
  applyStyle(project, { captions: draft.style }, false);
  for (const scene of project.scenes) {
    scene.silentDurationSec = draft.seconds || Math.min(3600, Math.ceil(sceneDuration(scene)));
    scene.background = { kind: 'image', assetId: background };
  }
  return project;
}

/** The preview, file and editable Studio copy all use the same timeline. */
export function scriptFrames(project: Project, picture: ImageBitmap) {
  const { duration, sceneStarts } = buildTimeline(project);
  const images = new Map([[assetKey(background), picture]]);
  function paint(context: CanvasRenderingContext2D, at: number) {
    const time = Math.max(0, Math.min(duration - 0.001, at));
    const index = sceneStarts.findLastIndex(start => start <= time);
    drawFrame(context, project, index, time - sceneStarts[index]!, images);
  }
  return { paint, duration };
}

export async function renderScript(project: Project, picture: Blob, mp4: boolean,
  signal: AbortSignal, progress: (fraction: number) => void) {
  const { width, height } = FRAME_SIZE[project.aspect];
  await loadFrameFonts(project.scenes.map(scene => scene.script).join(' '));
  signal.throwIfAborted();
  const image = await createImageBitmap(picture);
  try {
    const { duration, paint } = scriptFrames(project, image);
    return await movie(width, height, duration, (ctx, fraction) => paint(ctx, duration * fraction),
      signal, progress, { mp4 });
  } finally { image.close(); }
}

export async function editScript(store: StudioStore, project: Project, picture: Blob, name: string, signal: AbortSignal) {
  const blob = await cleanPicture(picture);
  signal.throwIfAborted();
  const asset = await store.addAsset({ name, kind: 'image', blob });
  try {
    signal.throwIfAborted();
    const copy = structuredClone(project);
    for (const scene of copy.scenes) scene.background = { kind: 'image', assetId: asset.id };
    await openNew(store, copy);
  } catch (error) {
    await store.assets.remove(asset.id);
    throw error;
  }
}
