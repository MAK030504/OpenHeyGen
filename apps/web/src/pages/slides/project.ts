import type { Asset, Avatar, BrandKit, Scene } from '@openheygen/contracts';
import { checkPermission, references, sceneDuration, type StudioStore } from '@openheygen/studio-core';
import { draftProject, openNew } from '../common/projects.ts';
import { exportProject } from '../projects/project-file.ts';
import { download, fileName } from '../common/format.ts';
import { selectedSlides, type Deck, type PresentationSettings } from './outline.ts';
import type { Slide } from './read.ts';

type Picture = Pick<Asset, 'id' | 'name' | 'width' | 'height'>;

// Studio paints the presenter underneath the slide layers. Leave room for it,
// including when a page has no script and would otherwise fill the frame.
function canvasArea(scene: Scene) {
  return scene.avatarId ? { left: scene.layout.x < .5 ? .2 : 0, width: .8 } : { left: 0, width: 1 };
}

/** Use the same editable layers for the page preview, exported movie and Studio. */
export function slideProject(title: string, slides: Slide[], kit?: BrandKit, avatar?: Avatar, settings: PresentationSettings = {}) {
  if (!slides.length) throw Error('Include at least one slide in the video.');
  const voice = settings.voice === undefined ? avatar?.voice : settings.voice;
  const project = draftProject({ title, scripts: slides.map(s => s.script), avatarId: avatar?.id, voice });
  if (kit) project.brandKitId = kit.id;
  const style = settings.captionStyle ?? 'plain';
  project.captions = { enabled: style !== 'off', styleId: style === 'off' ? 'plain' : style, y: 0.89, scale: 0.8 };
  for (const [i, slide] of slides.entries()) {
    const scene = project.scenes[i]!;
    scene.audioAssetId = slide.audioAssetId ?? null;
    if (scene.audioAssetId || !scene.script.trim()) scene.voice = null;
    scene.silentDurationSec = slide.seconds ?? Math.min(3600, Math.max(4, Math.ceil(sceneDuration(scene))));
    scene.background = { kind: 'color', color: slide.page ? '#161b25' : kit?.colors[0] ?? '#eff5ff' };
    scene.layout = { mode: 'circle', x: settings.presenterLeft ? .1 : .9, y: .5, scale: .54, radius: 0 };
    if (slide.page || !slide.text) continue;
    const base = () => ({ id: crypto.randomUUID(), from: 0, to: 1 });
    const align = slide.layout ?? 'left';
    const area = canvasArea(scene);
    const width = area.width * (slide.picture ? 0.49 : 0.9);
    const x = area.left + area.width * (slide.picture && (slide.pictureLeft ?? (align === 'right')) ? 0.46 : 0.05);
    scene.elements.push({
      ...base(), type: 'shape', shape: 'rect', name: 'Accent', color: kit?.colors[2] ?? '#1265dc',
      x: x + (width - 0.075) * (align === 'right' ? 1 : align === 'center' ? 0.5 : 0), y: 0.12, w: 0.075, h: 0.016,
    });
    const [heading = '', ...lines] = slide.text.split('\n');
    scene.elements.push({
      ...base(), type: 'text', name: 'Heading', text: heading.slice(0, 100), font: 'Title', color: kit?.colors[1] ?? '#112640',
      x, y: 0.18, w: width, h: 0.23,
      size: 62, weight: 800, align,
    });
    if (lines.length || heading.length > 100) scene.elements.push({
      ...base(), type: 'text', name: 'Body',
      text: [heading.slice(100), ...lines].filter(Boolean).join('\n'), font: 'Body', color: kit?.colors[1] ?? '#304769',
      x, y: 0.43, w: width, h: 0.36,
      size: 36, weight: 400, align,
    });
  }
  return project;
}

export function placePicture(scene: Scene, slide: Slide, asset: Picture, captions = true) {
  const ratio = (((asset.width || 1600) / (asset.height || 900)) * 9) / 16;
  const { left, width } = canvasArea(scene);
  const area = width * (!slide.page && slide.text ? 0.4 : 1);
  const height = captions && slide.script.trim() ? 0.78 : 1;
  const w = Math.min(area, ratio * height), h = w / ratio;
  scene.elements.unshift({
    id: crypto.randomUUID(), from: 0, to: 1, type: 'image', name: asset.name, assetId: asset.id,
    x: left + ((slide.pictureLeft ?? (slide.layout === 'right')) ? 0 : width - area) + (area - w) / 2, y: (height - h) / 2, w, h,
  });
}

export async function openDeck(store: StudioStore, deck: Deck, signal: AbortSignal, downloadFile=false) {
  const { brandKitId, avatarId } = deck;
  const title = deck.title.trim(), slides = selectedSlides(deck.slides);
  if (!slides.length) throw Error('Choose at least one slide.');
  const avatar = avatarId ? await store.avatars.get(avatarId) : undefined;
  if (avatarId && (!avatar || (await store.assets.get(avatar.photoAssetId))?.kind !== 'image')) {
    throw Error('This presenter needs permission or a new picture. Choose another presenter or remove it.');
  }
  const kit = brandKitId ? await store.brandKits.get(brandKitId) : undefined;
  if (brandKitId && !kit) throw Error('The presentation brand was deleted. Review the brand before continuing.');
  const project = slideProject(title, slides, kit, avatar, deck);
  let keeping = false;
  const assets = new Map<Blob, Asset>();
  try {
    for (const [i, slide] of slides.entries()) {
      signal.throwIfAborted();
      if (!slide.picture) continue;
      const asset = assets.get(slide.picture) ??
        await store.addAsset({ name: `${title} · ${i + 1}`, kind: 'image', blob: slide.picture });
      assets.set(slide.picture, asset);
      placePicture(project.scenes[i]!, slide, asset, project.captions.enabled);
    }
    // Library permissions can change while a saved review is closed or its pictures are being added.
    if (avatar) await checkPermission(store, avatar);
    for (const id of references(project).recordings) {
      signal.throwIfAborted();
      const recording = await store.assets.get(id);
      if (recording?.kind !== 'audio') throw Error('A recording is missing. Remove or replace it before opening these slides.');
      await checkPermission(store, recording);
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
    if (!keeping) await Promise.allSettled([...assets.values()].map(({id}) => store.assets.remove(id)));
  }
}
