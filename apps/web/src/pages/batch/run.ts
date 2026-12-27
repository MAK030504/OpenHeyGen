/** Makes every video of a batch, one after the other. No React in here. */
import { ProviderError, type Project, type Scene } from '@openheygen/contracts';
import { generateScene, renderProject, type BoundProvider, type StudioStore } from '@openheygen/studio-core';
import { errorMessage, planScenes, runScenes, type Resolution, type ScenePlan } from '../../editor/generate.ts';

export type VideoStatus =
  | { kind: 'waiting' } | { kind: 'running'; step: string; fraction: number } | { kind: 'done' }
  | { kind: 'failed'; message: string } | { kind: 'stopped' };

/** Kept until every video is made, so a reload does not lose the list. Finished scenes are saved in their projects. */
const KEY = 'ov.batch';
export function loadQueue(): string[] {
  try { const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
export const saveQueue = (ids: string[]): void => { if (ids.length) localStorage.setItem(KEY, JSON.stringify(ids)); else localStorage.removeItem(KEY); };

/** The videos that still have to be made. Deleted, trashed and exported projects are left out. */
export async function unfinished(store: StudioStore, ids: string[]): Promise<Project[]> {
  const exported = new Set((await store.exports.list()).map((v) => v.projectId));
  const all = await Promise.all(ids.map((id) => store.projects.get(id)));
  return all.filter((p): p is Project => Boolean(p) && !p!.trashedAt && !exported.has(p!.id));
}

export interface Sources { voice: BoundProvider | null; face: BoundProvider; resolution: Resolution }

export async function planVideo(store: StudioStore, project: Project, { voice, face, resolution }: Sources): Promise<ScenePlan[]> {
  const voiceFor = (scene: Scene) => (voice && scene.voice?.providerId === voice.adapter.manifest.id ? voice : null);
  return planScenes({ project, avatars: await store.avatars.list(), assets: await store.assets.list(), resolution, face, voiceFor });
}

export async function runBatch(options: Sources & {
  store: StudioStore; projects: Project[]; signal: AbortSignal;
  onStatus(projectId: string, status: VideoStatus): void;
  /** Replaced in tests, where there is no audio device or video recorder. */
  generate?: typeof generateScene; render?: typeof renderProject;
}): Promise<void> {
  const { store, projects, signal, onStatus, face, resolution, generate = generateScene, render = renderProject } = options;
  let stop = false;
  for (const { id } of projects) onStatus(id, { kind: 'waiting' });
  for (const { id } of projects) {
    if (stop || signal.aborted) { onStatus(id, { kind: 'stopped' }); continue; }
    try {
      const project = await store.projects.get(id);
      if (!project) throw new Error('This project was deleted.');
      const plans = await planVideo(store, project, options);
      const blocked = plans.find((p) => p.state === 'blocked');
      if (blocked) throw new Error(`Scene ${blocked.index + 1}: ${blocked.problems[0]?.message ?? 'needs fixing in the studio.'}`);
      let failed = '';
      await runScenes(plans.filter((p) => p.state === 'needed'), {
        signal, face,
        generate: async ({ scene, voice, index }, onProgress) => {
          try {
            const take = await generate({ store, scene, voice, talkingPhoto: face, resolution, signal, onProgress, ownerId: id });
            // Read again, so nothing that changed meanwhile is written over.
            const now = await store.projects.get(id);
            if (now) await store.projects.put({ ...now, scenes: now.scenes.map((s) => (s.id === scene.id ? { ...s, take } : s)), updatedAt: Date.now() });
            onStatus(id, { kind: 'running', step: `Scene ${index + 1} is ready`, fraction: 0 });
            return take;
          } catch (e) {
            // A wrong key or an empty balance fails every video the same way.
            if (e instanceof ProviderError && (e.code === 'auth' || e.code === 'balance')) stop = true;
            throw e;
          }
        },
        onRow: (_, row) => {
          if (row.kind === 'running') onStatus(id, { kind: 'running', step: row.step, fraction: row.fraction ?? 0 });
          if (row.kind === 'failed') failed ||= row.message;
        },
        onTake: () => {},
      });
      if (signal.aborted) { onStatus(id, { kind: 'stopped' }); continue; }
      if (failed) throw new Error(failed);
      const ready = (await store.projects.get(id))!;
      onStatus(id, { kind: 'running', step: 'Recording the video', fraction: 0 });
      const { blob, mimeType, durationSec } = await render({ store, project: ready, signal, onProgress: (fraction) => { if (!signal.aborted) onStatus(id, { kind: 'running', step: 'Recording the video', fraction }); } });
      const asset = await store.addAsset({ kind: 'video', name: `${ready.title}.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`, blob });
      await store.exports.put({ id: crypto.randomUUID(), projectId: id, title: ready.title, assetId: asset.id, mimeType, durationSec, createdAt: Date.now() });
      onStatus(id, { kind: 'done' });
    } catch (e) { onStatus(id, signal.aborted ? { kind: 'stopped' } : { kind: 'failed', message: errorMessage(e) }); }
  }
}
