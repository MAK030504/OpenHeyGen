import type { VoiceChoice } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';
import { changeProject, nextRevision } from '../../lib/project-change.ts';
import { loadLiked, saveLiked } from './tags.ts';

/** Clear matching defaults and takes in the latest drafts. No recordings, scripts or exports are deleted. */
export async function clearVoice(store: StudioStore, providerId: string, voiceId: string) {
  const matches = (v?: VoiceChoice | null) => v?.providerId === providerId && v.voiceId === voiceId;
  for (const project of await store.projects.list()) {
    if (!project.scenes.some(scene => matches(scene.voice))) continue;
    await changeProject(store, project.id, current => {
      if (!current?.scenes.some(scene => matches(scene.voice))) return;
      const scenes = current.scenes.map(scene => matches(scene.voice)
        ? {...scene, voice:null, take:scene.audioAssetId ? scene.take : null} : scene);
      return {...current, scenes, updatedAt:nextRevision(current.updatedAt)};
    });
  }
  for (const avatar of await store.avatars.list()) {
    if (!matches(avatar.voice)) continue;
    const latest = await store.avatars.get(avatar.id);
    if (latest && matches(latest.voice)) await store.avatars.put({...latest,voice:null});
  }
  saveLiked(loadLiked().filter(key => key !== providerId + ':' + voiceId));
}
