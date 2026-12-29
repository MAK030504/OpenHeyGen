import Fuse from 'fuse.js';
import { createInstance } from 'i18next';
import { hasConsent, sceneDuration, type StudioStore } from '@openheygen/studio-core';
import { templates, type Template } from '../templates-data.ts';
import { projectFromTemplate } from './build.ts';

const index = new Fuse(templates, {
  keys: ['name', 'topic', 'summary', 'scenes.script', 'scenes.elements.text'],
  ignoreLocation: true, threshold: 0.28,
});

export function findStarters(query: string, tab: string, wide: boolean) {
  const hits = query.trim() ? index.search(query.trim()).map(hit => hit.item) : templates;
  return hits.filter(t => (tab === 'Recommended' || t.topic === tab) && (t.aspect === '16:9') === wide);
}

export type Choices = { values: Record<string, string>; avatarId: string };
export const initialChoices: Choices = { values: {}, avatarId: '' };
export const quickUpdateExample: Choices = {
  avatarId: '',
  values: {
    'team name': 'Greenway Garden', date: 'Spring',
    'change one': 'the first seeds are in', 'change two': 'the herbs have sprouted',
    'change three': 'the paths are clear', 'one clear action': 'pick a watering day',
    day: 'Friday', contact: 'the welcome desk',
  },
};

// Isolate bracket interpolation from the active interface language. Both
// recipients (React text nodes and Studio canvas layers) render plain text.
const fields = createInstance();
void fields.init({
  lng: 'en', resources: {}, initAsync: false, keySeparator: false,
  interpolation: { prefix: '[', suffix: ']', escapeValue: false, skipOnVariables: true },
});

function names(template: Template) {
  const text = template.scenes.flatMap(scene => [
    scene.script, ...scene.elements.flatMap(item => item.type === 'text' ? [item.text] : []),
  ]);
  return text.flatMap(value => Array.from(value.matchAll(/\[([^\[\]\n]+)\]/g), match => match[1]!));
}

export function starterFields(template: Template) {
  return [...new Set(names(template).map(name => name.toLowerCase()))];
}

/** A field may be capitalized differently on the canvas and in the script. */
export function fillStarter(template: Template, {avatarId, values}: Choices) {
  const substitutions = Object.fromEntries(names(template).flatMap(name => {
    const value = values[name.toLowerCase()]?.trim();
    return value ? [[name, value]] : [];
  }));
  const fill = (text: string) => fields.services.interpolator.interpolate(text, substitutions, 'en', {});
  const project = projectFromTemplate(template, avatarId || null);
  for (const scene of project.scenes) {
    scene.script = fill(scene.script);
    scene.silentDurationSec = Math.ceil(sceneDuration(scene));
    for (const layer of scene.elements) {
      if (layer.type !== 'text') continue;
      layer.text = fill(layer.text);
      layer.name = layer.text.slice(0, 30);
    }
  }
  return project;
}

/** Re-check immediately before saving the project or exporting a file. */
export async function checkPresenter(store: StudioStore, id: string) {
  if (!id) return;
  const avatar = await store.avatars.get(id);
  if (!avatar || !hasConsent(avatar) || !(await store.assets.get(avatar.photoAssetId))) {
    throw Error('This presenter is missing or needs permission. Choose another presenter or remove it.');
  }
}
