import type { VoiceChoice } from '@openheygen/contracts';
import { hasConsent, type StudioStore } from '@openheygen/studio-core';
import { captions } from '../clipping/segments.ts';
import type { PicName } from '../common/parts.tsx';
import { draftProject } from '../../pages/common/projects.ts';
import { turns } from './script.ts';

export interface Speaker {
  name: string;
  voice?: VoiceChoice | null;
  id?: string;
  language: string;
  pic: PicName;
  at: string;
}
export interface Episode {
  cast: [Speaker, Speaker];
  own: boolean;
  topic: string;
  script: string;
  quality: '480p' | '720p';
  layout: string;
  length: string;
  scene: string;
  photo?: File;
}
export const exampleScript = [
  'Host: Why do we remember a street better after walking it?',
  'Guest: On foot, you have time to notice small things. A blue gate, a steep step, the smell of bread.',
  'Host: So the trick is to slow down?',
  'Guest: Try drawing your route when you get home. See which details return first.',
].join('\n');

/** readDocument folds line breaks. Here a line break can change the speaker. */
export async function readDialogue(file: File) {
  if (!/\.(md|txt|srt|vtt)$/i.test(file.name) || file.size > 1024 ** 2)
    throw Error('Choose a text, Markdown or subtitle file up to 1 MB.');
  const text = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const script = /\.(srt|vtt)$/i.test(file.name) ? captions(text).map(cue => cue.text).join('\n') : text.trim();
  turns(script);
  return script;
}

/** Some script sources supply unlabeled spoken sentences. Alternate only those drafts. */
export function writerDialogue(scenes: string[]) {
  const lines = scenes.flatMap(scene => scene.trim().split(/\n+/)).map(s => s.trim()).filter(Boolean);
  if (!lines.length) throw Error('No script came back. Try a more specific topic.');
  if (lines.some(line => /^(?:\*\*)?(?:host|guest)(?:\*\*)?\s*:/i.test(line))) return lines.join('\n');
  const parts = lines.length === 1 && typeof Intl.Segmenter !== 'undefined'
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(lines[0]!), part => part.segment.trim())
    : lines;
  return parts.map((part, i) => (i % 2 ? 'Guest: ' : 'Host: ') + part).join('\n');
}

export async function episodeProject(store: StudioStore, episode: Episode, signal: AbortSignal) {
  const lines = turns(episode.script);
  const project = draftProject({
    title: 'Podcast · ' + lines[0]!.text.slice(0, 55),
    aspect: episode.layout.startsWith('9') ? '9:16' : '16:9',
    scripts: lines.map(line => line.text),
  });
  for (const who of episode.cast) {
    if (!who.id) continue;
    const avatar = await store.avatars.get(who.id);
    signal.throwIfAborted();
    if (!avatar || !hasConsent(avatar)) throw Error('Choose a new presenter for ' + who.name + '. The portrait is missing or permission was withdrawn.');
  }
  for (const [i, line] of lines.entries()) {
    const who = episode.cast[line.speaker], scene = project.scenes[i]!;
    scene.avatarId = who.id ?? null;
    scene.voice = who.voice ?? null;
    scene.motionPrompt = episode.scene;
    scene.language = who.language;
    scene.background = { kind: 'color', color: line.speaker ? '#17334c' : '#392a52' };
    scene.layout = { mode: 'circle', radius: 0, scale: .85, x: .5, y: .43, speechMotion: 'lively' };
    scene.elements.push({ type: 'text', id: crypto.randomUUID(), name: 'Speaker',
      text: (who.id ? who.name : line.speaker ? 'Guest' : 'Host').slice(0, 70),
      x: .05, y: .05, w: .9, h: .1, size: 30, weight: 600, from: 0, to: 1, color: '#ffffff', background: '#172031',
      align: 'center' });
  }
  return project;
}
