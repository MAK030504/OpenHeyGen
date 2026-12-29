import type { Asset, Scene } from '@openheygen/contracts';
import { sceneDuration, type StudioStore } from '@openheygen/studio-core';
import { draftProject, openNew } from '../common/projects.ts';
import type { Slide } from './read.ts';

type Picture = Pick<Asset, 'id' | 'name' | 'width' | 'height'>;

/** Use the same editable layers for the page preview, exported movie and Studio. */
export function slideProject(title: string, slides: Slide[]) {
  if (!slides.length) throw Error('Include at least one slide in the video.');
  const project = draftProject({ title, scripts: slides.map(s => s.script) });
  project.captions = { enabled: true, styleId: 'plain', y: 0.89, scale: 0.8 };
  for (const [i, slide] of slides.entries()) {
    const scene = project.scenes[i]!;
    scene.silentDurationSec = slide.seconds ?? Math.min(3600, Math.max(4, Math.ceil(sceneDuration(scene))));
    scene.background = { kind: 'color', color: slide.page ? '#161b25' : '#eff5ff' };
    scene.layout = { mode: 'circle', x: 0.88, y: 0.8, scale: 0.5, radius: 0 };
    if (slide.page || !slide.text) continue;
    const base = () => ({ id: crypto.randomUUID(), from: 0, to: 1 });
    const x = slide.picture && slide.pictureLeft ? 0.46 : 0.05;
    scene.elements.push({
      ...base(), type: 'shape', shape: 'rect', name: 'Accent', color: '#1265dc',
      x, y: 0.12, w: 0.075, h: 0.016,
    });
    const [heading = '', ...lines] = slide.text.split('\n');
    scene.elements.push({
      ...base(), type: 'text', name: 'Heading', text: heading.slice(0, 100), color: '#112640',
      x, y: 0.18, w: slide.picture ? 0.49 : 0.86, h: 0.23,
      size: 62, weight: 800, align: 'left',
    });
    if (lines.length || heading.length > 100) scene.elements.push({
      ...base(), type: 'text', name: 'Body',
      text: [heading.slice(100), ...lines].filter(Boolean).join('\n'), color: '#304769',
      x, y: 0.43, w: slide.picture ? 0.49 : 0.86, h: 0.36,
      size: 36, weight: 400, align: 'left',
    });
  }
  return project;
}

export function placePicture(scene: Scene, slide: Slide, asset: Picture) {
  const ratio = (((asset.width || 1600) / (asset.height || 900)) * 9) / 16;
  const area = !slide.page && slide.text ? 0.4 : 1;
  const height = slide.script.trim() ? 0.78 : 1;
  const w = Math.min(area, ratio * height), h = w / ratio;
  scene.elements.unshift({
    id: crypto.randomUUID(), from: 0, to: 1, type: 'image', name: asset.name, assetId: asset.id,
    x: (slide.pictureLeft ? 0 : 1 - area) + (area - w) / 2, y: (height - h) / 2, w, h,
  });
}

export async function openDeck(store: StudioStore, title: string, slides: Slide[], signal: AbortSignal) {
  const project = slideProject(title, slides);
  const assets = new Map<Blob, Asset>();
  try {
    for (const [i, slide] of slides.entries()) {
      signal.throwIfAborted();
      if (!slide.picture) continue;
      const asset = assets.get(slide.picture) ??
        await store.addAsset({ name: `${title} · ${i + 1}`, kind: 'image', blob: slide.picture });
      assets.set(slide.picture, asset);
      placePicture(project.scenes[i]!, slide, asset);
    }
    signal.throwIfAborted();
    await openNew(store, project);
  } catch (e) {
    await Promise.allSettled([...assets.values()].map(({id}) => store.assets.remove(id)));
    throw e;
  }
}
