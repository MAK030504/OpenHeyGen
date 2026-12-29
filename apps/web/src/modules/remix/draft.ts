import type { Reference } from '../common/face-edit.tsx';
import { images, inspect, type Media } from '../common/files.tsx';
import { clearGrants, type SourceIds } from './grants.ts';
import { paintModels, type PaintModel } from './style.ts';

export type Tab = 'restyle' | 'recast';
export const initial = {
  style: 'Anime', prompt: '', people: [{ id: 'first', target: '' }] as Reference[],
  extra: '', paint: '' as PaintModel | '', amount: 85,
};
export type Edit = typeof initial & { media?: Media };
export type Draft = {
  media: Media;
  settings: typeof initial;
  tab: Tab;
  result?: Blob;
  at?: number;
  sources?: { clip?: SourceIds; portraits: Array<SourceIds | undefined> };
};

/** Re-read media metadata before replacing the current edit. Reopening a paid
 * result only needs local permission review, never another provider request. */
export async function reopen(draft: Draft, sources?: WeakMap<Blob, SourceIds>) {
  const media = await inspect(draft.media.blob, draft.media.name);
  const settings = { ...initial, ...draft.settings };
  if (!['restyle', 'recast'].includes(draft.tab) ||
      ![settings.prompt, settings.style, settings.extra, settings.paint].every(s => typeof s === 'string') ||
      settings.extra.length > 1000 ||
      (settings.paint && !paintModels.includes(settings.paint)) ||
      !Number.isFinite(settings.amount) || settings.amount < 5 || settings.amount > 100 ||
      !Array.isArray(settings.people) || !settings.people.length || settings.people.length > 3 ||
      settings.people.some(p => typeof p.id !== 'string' || typeof p.target !== 'string' || p.target.length > 300) ||
      new Set(settings.people.map(person => person.id)).size !== settings.people.length) {
    throw Error('Choose the original clip again.');
  }
  const people = clearGrants(settings.people);
  for (const person of people) {
    if (person.portrait) person.portrait = await inspect(person.portrait.blob, person.portrait.name, images);
  }
  const edit: Edit = { ...settings, media, people };
  if (draft.sources?.clip) sources?.set(media.blob, draft.sources.clip);
  people.forEach(({ portrait }, index) => {
    const links = draft.sources?.portraits[index];
    if (portrait && links) sources?.set(portrait.blob, links);
  });
  const at = Number.isFinite(draft.at) ? Math.max(0, Math.min(media.seconds, draft.at!)) : 0;
  const result = draft.result?.type.startsWith('video/') && draft.result.size ? draft.result : undefined;
  return { edit, at, result };
}
