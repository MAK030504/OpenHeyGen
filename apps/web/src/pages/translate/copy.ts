import type { Project, VoiceChoice } from '@openheygen/contracts';
import { createScene } from '@openheygen/studio-core';

/** texts is keyed by scene id. Takes and recordings are dropped because they speak the original language. */
export function translatedCopy(project: Project, language: string, texts: Record<string, string>, voice: VoiceChoice | null): Project {
  const now = Date.now();
  return {
    ...structuredClone(project), id: crypto.randomUUID(), title: `${project.title} (${language})`, createdAt: now, updatedAt: now,
    scenes: project.scenes.map((s) => ({ ...createScene(s), script: texts[s.id] ?? s.script, voice: voice ? { ...voice, speed: s.voice?.speed ?? voice.speed, volume: s.voice?.volume ?? voice.volume } : s.voice, audioAssetId: null, take: null })),
  };
}
