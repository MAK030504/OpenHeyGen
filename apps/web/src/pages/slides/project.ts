import type { StudioStore } from '@openheygen/studio-core';
import { draftProject, openNew } from '../common/projects.ts';
import type { Slide } from './read.ts';

export async function openDeck(store: StudioStore, title: string, slides: Slide[], signal: AbortSignal) {
  const project = draftProject({ title, scripts: slides.map((s) => s.script) });
  const ids: string[] = [];
  try {
    for (const [i, slide] of slides.entries()) {
      signal.throwIfAborted();
      const scene = project.scenes[i]!;
      scene.background = { kind: 'color', color: slide.page ? '#161b25' : '#eff5ff' };
      scene.layout = { mode: 'circle', x: 0.88, y: 0.8, scale: 0.5, radius: 0 };
      const base = () => ({ id: crypto.randomUUID(), from: 0, to: 1 });
      if (slide.picture) {
        const asset = await store.addAsset({ name: `${title} · ${i + 1}`, kind: 'image', blob: slide.picture });
        ids.push(asset.id);
        const ratio = (((asset.width || 1600) / (asset.height || 900)) * 9) / 16;
        const area = !slide.page && slide.text ? 0.4 : 1;
        const w = Math.min(area, ratio),
          h = w / ratio;
        scene.elements.push({
          ...base(),
          type: 'image',
          name: asset.name,
          assetId: asset.id,
          x: 1 - (area + w) / 2,
          y: (1 - h) / 2,
          w,
          h,
        });
      }
      if (!slide.page && slide.text) {
        scene.elements.push({
          ...base(),
          type: 'shape',
          shape: 'rect',
          name: 'Accent',
          color: '#1265dc',
          x: 0.05,
          y: 0.12,
          w: 0.075,
          h: 0.016,
        });
        const [heading, ...lines] = slide.text.split('\n');
        scene.elements.push({
          ...base(),
          type: 'text',
          name: 'Heading',
          text: heading!.slice(0, 100),
          color: '#112640',
          x: 0.05,
          y: 0.2,
          w: slide.picture ? 0.49 : 0.86,
          h: 0.26,
          size: 62,
          weight: 800,
          align: 'left',
        });
        if (lines.length || heading!.length > 100)
          scene.elements.push({
            ...base(),
            type: 'text',
            name: 'Body',
            text: [heading!.slice(100), ...lines].filter(Boolean).join('\n'),
            color: '#304769',
            x: 0.05,
            y: 0.5,
            w: slide.picture ? 0.49 : 0.76,
            h: 0.43,
            size: 36,
            weight: 400,
            align: 'left',
          });
      }
    }
    signal.throwIfAborted();
    await openNew(store, project);
  } catch (e) {
    await Promise.allSettled(ids.map((id) => store.assets.remove(id)));
    throw e;
  }
}
