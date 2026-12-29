import type { Scene, SceneTake, VoiceChoice } from '@openheygen/contracts';
import { hasConsent, isTakeCurrent, type StudioStore } from '@openheygen/studio-core';
import type { StoryRow } from '../landing/showcase.ts';

/** Keep an unchanged panel exactly once, even when the writer moves or repeats a line. */
export function revisePanels(previous: StoryRow[], lines: string[]): StoryRow[] {
  const matches = new Map<string, StoryRow[]>();
  for (const row of previous) {
    const key = row.text.trim();
    if (!matches.has(key)) matches.set(key, []);
    matches.get(key)!.push(row);
  }
  return lines.map(text => matches.get(text.trim())?.shift() ?? {id: crypto.randomUUID(), text});
}

/** Only revisit takes from this storyboard. Studio's own input fingerprint covers
 * voice, script, avatar and motion. Never carry a recording into a scripted scene. */
export async function priorTakes(store: StudioStore, rows: StoryRow[], avatarId: string | null,
  voice: VoiceChoice | null, signal: AbortSignal) {
  const found = new Map<string, SceneTake>();
  if (!voice) return found;
  if (avatarId) {
    const person = await store.avatars.get(avatarId);
    if (!person || !hasConsent(person)) throw Error('Check permission for the selected avatar before using its recordings.');
  }
  const byId = new Map(rows.map(r => [r.id, r]));
  const previous = (await store.projects.list()).filter(p => !p.trashedAt && !p.template)
    .sort((a,b) => b.updatedAt - a.updatedAt);
  for (const project of previous) {
    for (const scene of project.scenes) {
      signal.throwIfAborted();
      const row = byId.get(scene.id);
      if (!row || found.has(scene.id) || scene.audioAssetId || !scene.take?.segments.length) continue;
      const current: Scene = {...scene, avatarId, voice, script:row.text.trim(), language:undefined, motionPrompt:''};
      if (!await isTakeCurrent(current)) continue;
      const available = await Promise.all(scene.take.segments.map(async s =>
        (await store.assets.get(s.audioAssetId))?.kind === 'audio' &&
        (!s.videoAssetId || (await store.assets.get(s.videoAssetId))?.kind === 'video')));
      if (available.every(Boolean)) found.set(scene.id, scene.take);
    }
  }
  return found;
}
