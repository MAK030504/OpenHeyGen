import type { Aspect, Project, SceneElement, VoiceChoice } from '@openheygen/contracts';
import { createProject, createScene } from '@openheygen/studio-core';
import type { Talk } from './turns.ts';

export interface Speaker { avatarId: string; voice: VoiceChoice | null }

/** One scene for each turn, so the picture cuts to whoever is speaking. */
export function podcastProject(title: string, aspect: Aspect, talk: Talk, speakers: [Speaker, Speaker], nameTags: boolean): Project {
  const tag = (name: string): SceneElement => ({
    id: crypto.randomUUID(), name: 'Speaker name', type: 'text', text: name, color: '#ffffff', background: '#111111', size: 30, weight: 600, align: 'center',
    x: 0.05, y: 0.15, w: 0.3, h: 0.08, from: 0, to: 1,
  });
  return {
    ...createProject(aspect, title),
    scenes: talk.turns.map(({ speaker, text }) => ({
      ...createScene(), script: text, ...speakers[speaker], elements: nameTags ? [tag(talk.names[speaker]!)] : [],
    })),
  };
}
