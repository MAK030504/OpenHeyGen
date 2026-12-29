import type { Avatar, BrandKit } from '@openheygen/contracts';
import { drawFrame, prepareBrand, loadFrameFonts, loadFrameImages, sceneDuration } from '@openheygen/studio-core';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../services.tsx';
import { pictureLayer } from './movie.ts';
import { studioSlide, type Card, type PresentationSettings } from './outline.ts';
import { slideProject } from './project.ts';

export function SlidePreview({card, kit, avatar, settings}: {
  card: Card; kit?: BrandKit; avatar?: Avatar; settings: PresentationSettings;
}) {
  const {store} = useApp();
  const {voice, presenterLeft, captionStyle} = settings;
  const canvas = useRef<HTMLCanvasElement>(null);
  const portrait = useRef<{avatar: Avatar; store: typeof store; load: ReturnType<typeof loadFrameImages>} | null>(null);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    let live = true;
    const paint = async () => {
      const slide = studioSlide(card);
      if (kit) await prepareBrand(kit);
      await loadFrameFonts(slide.text + slide.script);
      if (!live) return;
      const bitmap = slide.picture ? await createImageBitmap(slide.picture) : undefined;
      try {
        if (!live) return;
        const ctx = canvas.current?.getContext('2d');
        if (!ctx) throw Error('Cannot show this slide.');
        const project = slideProject('', [slide], kit, avatar, {voice, presenterLeft, captionStyle});
        const scene = project.scenes[0]!;
        // Text edits do not need to read and decode the same photo again.
        if (!avatar) portrait.current = null;
        else if (portrait.current?.avatar !== avatar || portrait.current?.store !== store) {
          portrait.current = {avatar, store, load: loadFrameImages(project, store)};
        }
        const face = await portrait.current?.load;
        if (!live) return;
        if (face && !face.images.size) throw Error('Missing presenter');
        const images = pictureLayer(scene, slide, bitmap, project.captions.enabled);
        face?.images.forEach((image, key) => images.set(key, image));
        drawFrame(ctx, project, 0, sceneDuration(scene) / 2, images);
        setFailure('');
      } finally {
        bitmap?.close();
      }
    };
    void paint().catch(() => {
      if (live) {
        portrait.current = null;
        setFailure('Could not show this slide. Check the picture and presenter, then try again.');
      }
    });
    return () => { live = false; };
  }, [card, kit, avatar, voice, presenterLeft, captionStyle, store]);
  return <>
    <canvas width={960} height={540} ref={canvas} hidden={!!failure} className="sl-preview" aria-label="Slide preview" />
    {failure && <p role="alert">{failure}</p>}
  </>;
}
