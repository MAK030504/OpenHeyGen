import type { Avatar } from '@openheygen/contracts';
import { bindConsent, checkPermission, hasConsent, type StudioStore } from '@openheygen/studio-core';

export const neutral = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, shadows: 0, highlights: 0 };
export const presets = {
  Original: neutral,
  Refine: { ...neutral, contrast: 8, shadows: 10, saturation: 5 },
  Studio: { ...neutral, brightness: 5, contrast: 18, saturation: -6, highlights: -15 },
  Glow: { ...neutral, brightness: 7, warmth: 20, shadows: 12, contrast: -6 },
};
export const frame = { zoom: 100, x: 50, y: 50, mirror: false };
export type Appearance = typeof neutral & typeof frame;

export function crop(width: number, height: number, settings: Appearance) {
  const w = width * 100 / settings.zoom;
  const h = height * 100 / settings.zoom;
  return { x: (width - w) * settings.x / 100, y: (height - h) * settings.y / 100, w, h };
}

/** One pass through RGBA, leaving the original transparency intact. */
export function colorGrade(pixels: Uint8ClampedArray, settings: Appearance) {
  const { brightness, contrast, saturation, warmth, shadows, highlights } = settings;
  const gain = 1 + contrast / 100;
  const chroma = (1 + saturation / 100) * gain;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const light = luma / 255;
    const mid = (luma - 128) * gain + 128 + brightness +
      shadows * (1 - light) ** 2 + highlights * light ** 2;
    pixels[i] = mid + (r - luma) * chroma + warmth * 0.55;
    pixels[i + 1] = mid + (g - luma) * chroma;
    pixels[i + 2] = mid + (b - luma) * chroma - warmth * 0.55;
  }
}

export function paintLook(canvas: HTMLCanvasElement, image: ImageBitmap, settings: Appearance, maxSide = 2048) {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Cannot draw this portrait in your browser.');
  const { x, y, w, h } = crop(image.width, image.height, settings);
  if (settings.mirror) ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height);
  colorGrade(rgba.data, settings);
  ctx.putImageData(rgba, 0, 0);
}

export const identity = (a: Avatar) => a.identityId || a.id;

/** Looks get independent asset and avatar IDs so old videos keep their exact appearance. */
export async function saveLook(store: StudioStore, base: Avatar, name: string, blob: Blob) {
  const avatar = await store.avatars.get(base.id);
  if (!avatar || !hasConsent(avatar) || avatar.photoAssetId !== base.photoAssetId)
    throw Error('Confirm permission for the original avatar first.');
  await checkPermission(store, base, 'derive');
  if (!name.trim()) throw Error('Name this look.');
  const consent = await bindConsent({ ...avatar.consent, derivedFrom: avatar.id }, blob);
  const asset = await store.addAsset({ kind: 'image', name: name.trim(), blob });
  const next: Avatar = {
    ...avatar,
    consent,
    illustration: undefined,
    identityId: identity(avatar),
    id: crypto.randomUUID(),
    name: name.trim(),
    photoAssetId: asset.id,
    createdAt: Date.now(),
  };
  try {
    await store.avatars.put(next);
    return next;
  } catch (error) {
    await store.assets.remove(asset.id);
    throw error;
  }
}
