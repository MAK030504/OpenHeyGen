import type { BrandKit, BrandFont, FontRole } from '@openheygen/contracts';
import type { StudioStore } from './api.ts';

const active = new Map<string, Partial<Record<FontRole, string>>>();
const loaded = new Map<string, Promise<string>>();
export function brandFont(id: string | null, role: FontRole, base: string) {
  const face = id && active.get(id)?.[role];
  return face ? `${face}, ${base}` : base;
}
export async function registerFont(font: BrandFont) {
  if (!font.file) {
    if (
      !['Arial', 'Georgia', 'Verdana', 'Courier New', 'Times New Roman', 'Trebuchet MS', 'Helvetica', 'system-ui'].includes(font.name)
    )
      throw Error('Choose an installed font or upload a font file.');
    return font.name;
  }
  if (typeof FontFace === 'undefined' || !document.fonts) throw Error('This browser cannot load custom fonts.');
  const family = 'OHG' + font.id.replace(/[^a-zA-Z0-9]/g, '');
  const hit = loaded.get(family);
  if (hit) return hit;
  const pending = font.file
    .arrayBuffer()
    .then(async (bytes) => {
      const face = new FontFace(family, bytes);
      await face.load();
      document.fonts.add(face);
      return family;
    })
    .catch(() => {
      loaded.delete(family);
      throw Error('Cannot load this font. Try another WOFF2, WOFF, TTF or OTF file.');
    });
  loaded.set(family, pending);
  return pending;
}
export async function prepareBrand(kit: BrandKit) {
  const resolved: Partial<Record<FontRole, string>> = {};
  for (const role of ['Body', 'Title', 'Label'] as const) {
    const font = kit.fonts?.[role];
    if (font) resolved[role] = await registerFont(font);
  }
  active.set(kit.id, resolved);
}
export async function loadBrand(store: StudioStore, id: string | null, snapshot?: BrandKit) {
  if (snapshot) return prepareBrand(snapshot);
  if (!id) return;
  const kit = await store.brandKits.get(id);
  if (kit) await prepareBrand(kit);
  else active.delete(id);
}
