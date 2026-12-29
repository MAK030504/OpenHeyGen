import type { BrandEdition, BrandKit, FontRole } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';
import { z } from 'zod';
import { brandFiles, edition } from './kits.ts';

const id = z.string().min(1).max(200);
const animation = z.enum(['none','fade','rise','slide','grow']);
const ids = z.array(id).max(1000);
const font = z.object({ id, name:z.string().min(1).max(255), data:z.string().max(11184812).optional() });
const motion = z.object({
  id, title:z.string().max(140), subtitle:z.string().max(140), kind:z.enum(['Opening','Ending','Lower third']),
  enter:animation, exit:animation, ms:z.number().int().min(100).max(1200)
});
const schema = z.object({
  id, revision:z.number().int().positive(), name:z.string().min(1).max(80),
  createdAt:z.number().nonnegative(), updatedAt:z.number().nonnegative().optional(),
  colors:z.array(z.string().regex(/^#[a-f0-9]{6}$/i)).min(1).max(8),
  motions:z.array(motion).max(500).optional(), logoAssetId:id.nullable(),
  logoAssetIds:ids.optional(), assetIds:ids.optional(), avatarIds:ids.optional(),
  fonts:z.object({Body:font.optional(),Label:font.optional(),Title:font.optional()}).optional()
});
type Encoded = z.infer<typeof schema>;
const roles: FontRole[] = ['Body','Label','Title'];

export async function encodeEdition(kit: BrandKit, encode: (file:Blob) => Promise<string[]>) {
  const fonts: Encoded['fonts'] = {};
  for (const role of roles) {
    const face = kit.fonts?.[role];
    if (face) fonts[role] = {id:face.id,name:face.name,...face.file && {data:(await encode(face.file)).join('')}};
  }
  return schema.parse({...edition(kit), fonts});
}

export function decodeEdition(raw: unknown): BrandEdition {
  const result = schema.safeParse(raw);
  if (!result.success) throw Error('This brand file is incomplete. Export it again.');
  const {fonts:encoded,...value} = result.data;
  const fonts: BrandEdition['fonts'] = {};
  for (const role of roles) {
    const face = encoded?.[role];
    if (!face) continue;
    let file: Blob | undefined;
    if (face.data !== undefined) {
      try {
        const bytes = atob(face.data);
        if (!bytes || bytes.length > 8 * 1024 ** 2) throw Error();
        file = new Blob([Uint8Array.from(bytes, x => x.charCodeAt(0))]);
      } catch { throw Error('A brand font is damaged. Export a fresh copy.'); }
    }
    fonts[role] = {id:face.id,name:face.name,...file && {file}};
  }
  return {...value,fonts};
}

export function remapEdition(kit: BrandEdition, assets: Map<string,string>, avatars: Map<string,string>): BrandEdition {
  const files = (ids?: string[]) => (ids ?? []).flatMap(x => assets.get(x) ?? []);
  const fonts: BrandEdition['fonts'] = {};
  for (const role of roles) {
    const face = kit.fonts?.[role];
    if (face) fonts[role] = {...face,id:crypto.randomUUID()};
  }
  return {...kit,id:crypto.randomUUID(),fonts,
    logoAssetId:kit.logoAssetId && assets.get(kit.logoAssetId) || null,
    assetIds:files(kit.assetIds),logoAssetIds:files(kit.logoAssetIds),
    avatarIds:kit.avatarIds?.flatMap(x => avatars.get(x) ?? [])};
}

/** Backups contain the media used in this video only. Use the kit ZIP for the whole library. */
export async function projectBrand(store: StudioStore, project: import('@openheygen/contracts').Project,
  used: Set<string>, people: Set<string>, encode: (file:Blob) => Promise<string[]>) {
  const kit = project.brandSnapshot ?? (project.brandKitId ? await store.brandKits.get(project.brandKitId) : undefined);
  if (!kit) return {brandKitId:null,brandSnapshot:undefined,brandVersion:undefined};
  const snapshot = await encodeEdition(kit, encode);
  snapshot.logoAssetId = snapshot.logoAssetId && used.has(snapshot.logoAssetId) ? snapshot.logoAssetId : null;
  snapshot.logoAssetIds = snapshot.logoAssetIds?.filter(x=>used.has(x));
  snapshot.assetIds = snapshot.assetIds?.filter(x=>used.has(x));
  snapshot.avatarIds = snapshot.avatarIds?.filter(x=>people.has(x));
  return {brandKitId:project.brandKitId, brandVersion:snapshot.revision, brandSnapshot:snapshot};
}

export function validateFiles(kit: BrandEdition, kinds: Map<string,string>) {
  for (const file of brandFiles(kit)) {
    const logo = kit.logoAssetId === file || kit.logoAssetIds?.includes(file);
    const kind = kinds.get(file);
    if (kind !== 'image' && (logo || kind !== 'video')) throw Error('A picture or clip is missing from this brand file.');
  }
}
