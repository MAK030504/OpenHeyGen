import type { BrandKit, BrandMotion, SceneElement } from '@openheygen/contracts';
import { readable } from './styles.ts';
export function layers(kit: BrandKit, p: BrandMotion): SceneElement[] {
  const title = p.kind !== 'Lower third';
  const background = kit.colors[0] ?? '#102130';
  const color = kit.colors[1] ?? readable(background);
  const accent = kit.colors[2] ?? color;
  const base = () => ({
    id: crypto.randomUUID(),
    from: p.kind === 'Ending' ? 0.55 : 0,
    to: p.kind === 'Opening' ? 0.45 : 1,
    enter: p.enter,
    exit: p.exit,
    transitionMs: p.ms,
  });
  const items: SceneElement[] = [
    {
      ...base(),
      name: p.kind + ' panel',
      type: 'shape',
      shape: 'rect',
      color: background,
      x: title ? 0 : 0.04,
      y: title ? 0 : 0.57,
      w: title ? 1 : 0.62,
      h: title ? 1 : 0.17,
    },
    {
      ...base(),
      name: 'Accent',
      type: 'shape',
      shape: 'rect',
      color: accent,
      x: title ? 0.44 : 0.04,
      y: title ? 0.33 : 0.57,
      w: title ? 0.12 : 0.008,
      h: title ? 0.01 : 0.17,
    },
    {
      ...base(),
      name: p.kind,
      type: 'text',
      text: p.title,
      size: title ? 72 : 44,
      weight: 800,
      align: title ? 'center' : 'left',
      color,
      x: title ? 0.09 : 0.07,
      y: title ? 0.39 : 0.59,
      w: title ? 0.82 : 0.55,
      h: title ? 0.19 : 0.08,
    },
  ];
  if (p.subtitle)
    items.push({
      ...base(),
      type: 'text',
      name: 'Subtitle',
      text: p.subtitle,
      size: title ? 35 : 26,
      weight: 400,
      align: title ? 'center' : 'left',
      color,
      x: title ? 0.12 : 0.07,
      y: title ? 0.62 : 0.675,
      w: title ? 0.76 : 0.55,
      h: title ? 0.15 : 0.06,
    });
  if (title && kit.logoAssetId)
    items.push({ ...base(), type: 'image', name: 'Brand logo', assetId: kit.logoAssetId, x: 0.43, y: 0.1, w: 0.14, h: 0.16 });
  return items;
}
