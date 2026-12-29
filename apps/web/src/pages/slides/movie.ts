import { FRAME_SIZE, type BrandKit, type Scene } from '@openheygen/contracts';
import { assetKey, buildTimeline, drawFrame, loadFrameFonts, prepareBrand } from '@openheygen/studio-core';
import { movie } from '../../modules/common/convert.ts';
import { selectedSlides, type Deck } from './outline.ts';
import { placePicture, slideProject } from './project.ts';
import type { Slide } from './read.ts';

export function pictureLayer(scene: Scene, slide: Slide, picture?: ImageBitmap, captions = true) {
  const images = new Map<string, CanvasImageSource>();
  if (picture) {
    placePicture(scene, slide, {
      id: 'slide', name: 'Slide picture', width: picture.width, height: picture.height,
    }, captions);
    images.set(assetKey('slide'), picture);
  }
  return images;
}

export async function renderSlides(deck: Deck, mp4: boolean, signal: AbortSignal, tick: (n: number) => void, kit?: BrandKit) {
  const slides = selectedSlides(deck.slides);
  if (deck.voice || deck.avatarId || slides.some(slide => slide.audioAssetId))
    throw Error('Open these slides in Studio to export with narration or a presenter.');
  const project = slideProject(deck.title, slides, kit, undefined, deck);
  if (kit) await prepareBrand(kit);
  const { width, height } = FRAME_SIZE[project.aspect];
  const { duration, sceneStarts } = buildTimeline(project);
  await loadFrameFonts(slides.map(s => s.text + s.script).join(''));
  signal.throwIfAborted();
  // Decode only the current picture, even for a long scanned PDF.
  let active = -1, bitmap: ImageBitmap | undefined;
  let images = new Map<string, CanvasImageSource>();
  try {
    return await movie(width, height, duration, async (ctx, fraction) => {
      const time = fraction * duration;
      const index = sceneStarts.findLastIndex(start => start <= time);
      if (index !== active) {
        bitmap?.close();
        bitmap = undefined;
        const slide = slides[index]!;
        if (slide.picture) {
          bitmap = await createImageBitmap(slide.picture);
          signal.throwIfAborted();
        }
        images = pictureLayer(project.scenes[index]!, slide, bitmap, project.captions.enabled);
        active = index;
      }
      drawFrame(ctx, project, index, time - sceneStarts[index]!, images);
    }, signal, tick, {mp4});
  } finally {
    bitmap?.close();
  }
}
