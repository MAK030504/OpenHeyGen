import { hasConsent, type StudioStore } from '@openheygen/studio-core';
import { draftProject, openNew } from '../common/projects.ts';
import { exportProject } from '../projects/project-file.ts';
import { download, fileName } from '../common/format.ts';
import type { Slide } from './read.ts';

export async function openDeck(store: StudioStore, title: string, slides: Slide[], signal: AbortSignal, brandKitId?: string, avatarId?: string, downloadFile=false) {
  if (!slides.length) throw Error('Choose at least one slide.');
  const avatar = avatarId ? await store.avatars.get(avatarId) : undefined;
  if (avatarId && (!avatar || !hasConsent(avatar) || !await store.assets.get(avatar.photoAssetId))) {
    throw Error('This presenter needs permission or a new picture. Choose another presenter or remove it.');
  }
  const project = draftProject({ title, scripts: slides.map((s) => s.script), avatarId: avatar?.id, voice:avatar?.voice });
  const kit = brandKitId && await store.brandKits.get(brandKitId);
  if (brandKitId && !kit) throw Error('The presentation brand was deleted. Review the brand before continuing.');
  if (kit) project.brandKitId = kit.id;
  const ids: string[] = [];
  let keeping = false;
  try {
    for (const [i, slide] of slides.entries()) {
      signal.throwIfAborted();
      const scene = project.scenes[i]!;
      const align = slide.layout ?? 'left';
      const right = align==='right';
      const left = right && slide.picture ? 0.46 : 0.05;
      const width = slide.picture ? 0.49 : 0.9;
      scene.background = { kind: 'color', color: slide.page ? '#161b25' : kit ? kit.colors[0]! : '#eff5ff' };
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
          x: right ? (area-w)/2 : 1 - (area + w) / 2,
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
          color: kit && kit.colors[2] || '#1265dc',
          x: left + (width - 0.075)*(right ? 1 : align==='center'?0.5:0),
          y: 0.12,
          w: 0.075,
          h: 0.016,
        });
        const [heading, ...lines] = slide.text.split('\n');
        scene.elements.push({
          ...base(),
          type: 'text',
          name: 'Heading',
          font:'Title',
          text: heading!.slice(0, 100),
          color: kit && kit.colors[1] || '#112640',
          x: left,
          y: 0.2,
          w: width,
          h: 0.26,
          size: 62,
          weight: 800,
          align,
        });
        if (lines.length || heading!.length > 100)
          scene.elements.push({
            ...base(),
            type: 'text',
            name: 'Body',
            font:'Body',
            text: [heading!.slice(100), ...lines].filter(Boolean).join('\n'),
            color: kit && kit.colors[1] || '#304769',
            x: left,
            y: 0.5,
            w: width,
            h: 0.43,
            size: 36,
            weight: 400,
            align,
          });
      }
    }
    signal.throwIfAborted();
    if (downloadFile) {
      const file = await exportProject(store, project);
      signal.throwIfAborted();
      download(file,fileName(title,'json'));
    } else {
      await openNew(store, project);
      keeping = true;
    }
  } finally {
    if (!keeping) await Promise.allSettled(ids.map((id) => store.assets.remove(id)));
  }
}
