import type { BrandKit, LogoKind } from '@openheygen/contracts';

export const newKit = (name: string, colors: string[]): BrandKit => ({ id: crypto.randomUUID(), name, colors: [...colors], logos: [], createdAt: Date.now() });
/** The logo files are shared. Each goes only when no system uses it any more. */
export const copyKit = (k: BrandKit): BrandKit => ({ ...structuredClone(k), id: crypto.randomUUID(), name: `Copy of ${k.name}`.slice(0, 80), createdAt: Date.now() });

export const LOGOS: Record<LogoKind, { name: string; note: string }> = {
  standard: { name: 'Standard logo', note: 'For most places' }, light: { name: 'Light logo', note: 'For dark backgrounds' }, dark: { name: 'Dark logo', note: 'For light backgrounds' }, small: { name: 'Small logo', note: 'For corners and small sizes' },
};
