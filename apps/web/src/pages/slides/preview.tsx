import type { BrandKit } from '@openheygen/contracts';
import { drawFrame, prepareBrand, loadFrameFonts, sceneDuration } from '@openheygen/studio-core';
import { useEffect, useRef, useState } from 'react';
import { pictureLayer } from './movie.ts';
import { studioSlide, type Card } from './outline.ts';
import { slideProject } from './project.ts';

export function SlidePreview({card, kit}: {card: Card; kit?: BrandKit}) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
        const project = slideProject('', [slide], kit);
        const scene = project.scenes[0]!;
        const images = pictureLayer(scene, slide, bitmap);
        drawFrame(ctx, project, 0, sceneDuration(scene) / 2, images);
        setFailure('');
      } finally {
        bitmap?.close();
      }
    };
    void paint().catch(() => {
      if (live) setFailure('Could not show this slide. Try another picture or reopen the presentation.');
    });
    return () => { live = false; };
  }, [card, kit]);
  return <>
    <canvas width={960} height={540} ref={canvas} hidden={!!failure} className="sl-preview" aria-label="Slide preview" />
    {failure && <p role="alert">{failure}</p>}
  </>;
}
