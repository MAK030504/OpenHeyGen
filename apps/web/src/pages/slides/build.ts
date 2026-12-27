import type { Aspect, ImageElement, Project, SceneElement, TextElement } from '@openheygen/contracts';
import { createProject, createScene, type StudioStore } from '@openheygen/studio-core';
import type { Slide } from './pptx.ts';

/** What the avatar says: the speaker notes, or else the words on the slide. */
export const spokenText = (s: Slide): string => s.notes || [s.title, ...s.lines].filter(Boolean).map((l) => (/[.!?。！？:]$/.test(l) ? l : `${l}.`)).join(' ');

/** One scene per slide: a plain page with the words and picture, and the avatar in a circle in the corner. */
export async function slidesProject(store: StudioStore, slides: Slide[], options: { title: string; aspect: Aspect; avatarId: string | null }): Promise<Project> {
  const tall = options.aspect === '9:16';
  const text = (content: string, size: number, weight: 400 | 800, y: number, h: number, w: number): TextElement => ({
    id: crypto.randomUUID(), name: weight === 800 ? 'Slide title' : 'Slide text', type: 'text', text: content, color: '#191919', size, weight, align: 'left', x: 0.06, y, w, h, from: 0, to: 1,
  });
  const scenes = [];
  for (const slide of slides) {
    const elements: SceneElement[] = [];
    const beside = slide.picture && !tall;
    const width = beside && slide.lines.length ? 0.46 : 0.88;
    if (slide.title) elements.push(text(slide.title, 52, 800, 0.08, 0.18, 0.88));
    if (slide.lines.length) elements.push(text(slide.lines.join('\n'), 30, 400, 0.3, slide.picture && tall ? 0.24 : 0.46, width));
    if (slide.picture) {
      const asset = await store.addAsset({ kind: 'image', name: slide.picture.name, blob: new Blob([slide.picture.bytes.slice()], { type: slide.picture.type }) });
      const place = tall ? { x: 0.06, y: slide.lines.length ? 0.56 : 0.3, w: 0.88, h: slide.lines.length ? 0.26 : 0.5 }
        : slide.lines.length ? { x: 0.56, y: 0.3, w: 0.38, h: 0.38 } : { x: 0.15, y: 0.28, w: 0.7, h: 0.4 };
      elements.push({ id: crypto.randomUUID(), name: 'Slide picture', type: 'image', assetId: asset.id, ...place, from: 0, to: 1 } satisfies ImageElement);
    }
    scenes.push({
      ...createScene(), script: spokenText(slide), avatarId: options.avatarId, elements,
      background: { kind: 'color' as const, color: '#ffffff' }, layout: { mode: 'circle' as const, radius: 1, x: tall ? 0.8 : 0.9, y: tall ? 0.9 : 0.84, scale: 0.5 },
    });
  }
  return { ...createProject(options.aspect, options.title), scenes };
}
