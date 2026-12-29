import { hasConsent, type StudioStore } from '@openheygen/studio-core';
import { draftProject, openNew } from '../common/projects.ts';
import { exportProject } from '../projects/project-file.ts';
import { download, fileName } from '../common/format.ts';
import { fitPicture, slideLayout, frame } from './layout.ts';
import type { Slide } from './read.ts';

export async function openDeck(store: StudioStore, title: string, slides: Slide[], signal: AbortSignal, brandKitId?: string, avatarId?: string, downloadFile=false) {
  if (!slides.length) throw Error('Choose at least one slide.');
  const avatar = avatarId ? await store.avatars.get(avatarId) : undefined;
  if (avatarId && (!avatar || !hasConsent(avatar) || !await store.assets.get(avatar.photoAssetId))) {
    throw Error('This presenter needs permission or a new picture. Choose another presenter or remove it.');
  }
  const project = draftProject({ title, scripts: slides.map((s) => s.script), avatarId: avatar?.id, voice:avatar?.voice });
  const kit = brandKitId ? await store.brandKits.get(brandKitId) : undefined;
  if (brandKitId && !kit) throw Error('The presentation brand was deleted. Review the brand before continuing.');
  if (kit) project.brandKitId = kit.id;
  const ids: string[] = [];
  let keeping = false;
  try {
    for (const [i, slide] of slides.entries()) {
      signal.throwIfAborted();
      const scene = project.scenes[i]!;
      const layout = slideLayout(slide,kit);
      scene.background = { kind: 'color', color: layout.background };
      scene.layout = { mode: 'circle', x: 0.88, y: 0.8, scale: 0.5, radius: 0 };
      const base = () => ({ id: crypto.randomUUID(), from: 0, to: 1 });
      if (slide.picture) {
        const asset = await store.addAsset({ name: `${title} · ${i + 1}`, kind: 'image', blob: slide.picture });
        ids.push(asset.id);
        scene.elements.push({
          ...base(), type: 'image', name: asset.name, assetId: asset.id,
          ...fitPicture(layout.picture, asset.width || frame.width, asset.height || frame.height),
        });
      }
      if (layout.accent) scene.elements.push({
        ...base(), type: 'shape', shape: 'rect', name: 'Accent', ...layout.accent,
      });
      for (const layer of layout.text) {
        if (layer.text) scene.elements.push({ ...base(), type: 'text', ...layer });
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
