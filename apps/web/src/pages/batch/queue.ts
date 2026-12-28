import type { Project } from '@openheygen/contracts';
import { generateScene, renderProject } from '@openheygen/studio-core';
import { resolutionFor, voiceSourceFor } from '../../editor/context.tsx';
import { describeCost, planScenes, totalCost } from '../../editor/generate.ts';
import { oldJobs } from '../../editor/old-jobs.ts';
import type { AppServices } from '../../services.tsx';
import { fileName } from '../common/format.ts';
import { key, localValue } from '../common/local.ts';

export const queue = localValue('ov.batch.queue.v1', raw =>
  Array.isArray(raw) ? [...new Set(raw.map(key).filter(Boolean))] : []);
export interface Job { app: AppServices; projects?: Project[]; signal: AbortSignal; progress: (message:string) => void }

export async function runBatch(job: Job) {
  const work = async () => {
    const { app, projects, signal, progress } = job;
    const { store } = app;
    const pending = queue.get();
    if (projects && pending.length) throw Error('Resume or clear the previous batch first.');
    const face = app.bound('talking-photo');
    if (!face || (face.adapter.manifest.location !== 'browser' && !face.adapter.talkingPhoto)) throw Error('Choose an avatar animation source in AI sources first.');
    const resolution = resolutionFor(app, face);
    const [avatars, assets, exports] = await Promise.all([store.avatars.list(), store.assets.list(), store.exports.list()]);
    const ids = pending.filter(id => !exports.some(v => v.projectId === id));
    const list = projects ?? await Promise.all(ids.map(async id => {
      const saved = await store.projects.get(id);
      if (!saved || saved.trashedAt) throw Error('A queued project is missing. Restore it or clear the queue.');
      return saved;
    }));
    if (!list.length) { queue.set([]); return; }
    const plans = await Promise.all(list.map(async project => {
      const rows = await planScenes({ project, face, resolution, avatars, assets, voiceFor: s => voiceSourceFor(app, s) });
      const blocked = rows.find(r => r.state === 'blocked');
      if (blocked) throw Error(project.title + ' — ' + blocked.problems.map(p => p.message).join(' '));
      const old = oldJobs(project);
      for (const r of rows) if (old.has(r.scene.id)) throw Error('Check this request in Studio. ' + old.get(r.scene.id));
      return { project, rows: rows.filter(r => r.state === 'needed') };
    }));
    signal.throwIfAborted();
    const needed = plans.flatMap(p => p.rows);
    const providers = [...new Map(needed.flatMap(r => [face, r.voice]).flatMap(p =>
      p ? [[p.adapter.manifest.id, p.adapter.manifest] as const] : [])).values()];
    const cost = describeCost(totalCost(needed.map(p => p.estimate)), needed.length);
    const disclosure = providers.map(p => p.name + ' — ' + p.dataSent).join('\n');
    if (!confirm('Render ' + plans.length + ' videos at ' + resolution + '? Generate ' + needed.length +
      ' scenes. Estimated total ' + cost + '.\n' + disclosure +
      '\nContinue only with permission for all voices and portraits. Providers may bill work already sent even if stopped.')) return;
    signal.throwIfAborted();
    if (projects) for (const project of projects) await store.projects.put(project);
    queue.set(list.map(p => p.id));
    const check = async (project: Project) => {
      const stored = await store.projects.get(project.id);
      if (JSON.stringify(stored) !== JSON.stringify(project)) throw Error('The project changed in another tab. Review it before resuming.');
      signal.throwIfAborted();
    };
    for (const [i, plan] of plans.entries()) {
      let project = plan.project;
      const label = 'Video ' + (i+1) + ' of ' + plans.length + ' · ';
      for (const { scene, voice, index } of plan.rows) {
        await check(project);
        const sceneLabel = label + 'Scene ' + (index+1);
        progress(sceneLabel);
        const take = await generateScene({ store, scene, voice, talkingPhoto:face, resolution, signal,
          ownerId:project.id, onProgress:p => progress(sceneLabel + ' · ' + p.step) });
        await check(project);
        project = { ...project, updatedAt:Date.now(), scenes:project.scenes.map(s => s.id === scene.id ? {...s, take} : s) };
        await store.projects.put(project);
      }
      await check(project);
      progress(label + 'Rendering');
      const { blob, mimeType, durationSec } = await renderProject({ store, project, signal, onProgress:f => progress(label + Math.round(f*100) + '%') });
      await check(project);
      const name = fileName(project.title,mimeType.includes('mp4')?'mp4':'webm');
      const asset = await store.addAsset({kind:'video',name,blob});
      try { await store.exports.put({id:crypto.randomUUID(), projectId:project.id, assetId:asset.id, title:project.title, mimeType,durationSec,createdAt:Date.now()}); }
      catch (error) { await store.assets.remove(asset.id); throw error; }
      queue.set(list.slice(i+1).map(p => p.id));
    }
    app.toast('Batch saved in Exported Videos.');
  };
  if (navigator.locks) await navigator.locks.request('ov.batch.run', { ifAvailable:true }, async lock => {
    if (!lock) throw Error('Another tab is processing a batch.');
    await work();
  });
  else await work();
}
