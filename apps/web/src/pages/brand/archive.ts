import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate';
import type { StudioStore } from '@openheygen/studio-core';
import type { BrandKit } from '@openheygen/contracts';
import { z } from 'zod';
import { brandFiles, edition } from './kits.ts';
import { decodeEdition, encodeEdition, remapEdition, validateFiles } from './portable.ts';
import { toBase64 } from '../projects/project-file.ts';
import { prepareBrand } from '@openheygen/studio-core';

const manifest = z.object({
  format:z.literal('openheygen-brand-1'), kit:z.unknown(),
  assets:z.array(z.object({id:z.string().min(1).max(200), name:z.string().max(1024),
    type:z.enum(['image/png','image/jpeg','image/webp','video/mp4','video/webm'])})).max(1000)
});
const MAX = 220 * 1024 ** 2;
const tooLarge = 'The kit is too large for one archive. Keep the selected version under 220 MB.';

export async function exportKit(store:StudioStore, kit: BrandKit, signal:AbortSignal) {
  const assets = [];
  const files:Record<string,Uint8Array> = {};
  let size = 0;
  for (const id of brandFiles(edition(kit))) {
    signal.throwIfAborted();
    const asset = await store.assets.get(id);
    if (!asset) throw Error('A picture or clip was deleted. Restore it or remove it from the kit first.');
    size += asset.blob.size;
    if (size > MAX) throw Error(tooLarge);
    files['asset-' + assets.length] = new Uint8Array(await asset.blob.arrayBuffer());
    assets.push({id,name:asset.name,type:asset.blob.type});
  }
  const data = manifest.parse({format:'openheygen-brand-1',kit:await encodeEdition(kit,toBase64),assets});
  files['brand.json'] = strToU8(JSON.stringify(data));
  if (size + files['brand.json'].length > MAX) throw Error(tooLarge);
  signal.throwIfAborted();
  // Pictures, clips and web fonts are already compressed.
  return new Blob([new Uint8Array(zipSync(files,{level:0}))],{type:'application/zip'});
}

export async function importKit(store:StudioStore,file:Blob,signal:AbortSignal) {
  if (file.size > MAX + 128 * 1024) throw Error(tooLarge);
  const names = new Set<string>();
  let size = 0;
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()),{filter(entry) {
    if (entry.compression !== 0 || entry.size !== entry.originalSize || names.has(entry.name) ||
      !/^(brand\.json|asset-\d{1,4})$/.test(entry.name)) throw Error('Choose an exported brand ZIP without changing its contents.');
    names.add(entry.name);
    size += entry.originalSize;
    if (size > MAX || names.size > 1001 || entry.name === 'brand.json' && entry.originalSize > 35 * 1024 ** 2) throw Error(tooLarge);
    return true;
  }});
  const raw = entries['brand.json'];
  if (!raw) throw Error('Choose a brand ZIP exported by this studio.');
  const {assets,kit} = manifest.parse(JSON.parse(strFromU8(raw)));
  const decoded = decodeEdition(kit);
  const kinds = new Map(assets.map(a=>[a.id,a.type.split('/')[0]!]));
  validateFiles(decoded,kinds);
  const used = new Set(brandFiles(decoded));
  if (kinds.size !== assets.length || used.size !== assets.length) throw Error('The file list in this kit has changed.');
  const added = new Map<string,string>();
  try {
    for (const [i,asset] of assets.entries()) {
      signal.throwIfAborted();
      const data=entries['asset-'+i];
      if (!data) throw Error('A brand file is missing.');
      const blob=new Blob([new Uint8Array(data)],{type:asset.type});
      const item=await store.addAsset({kind:asset.type.startsWith('video/')?'video':'image', name:asset.name,blob});
      added.set(asset.id,item.id);
    }
    // Portraits and grants stay local. Only the same local library can resolve these preferences.
    const known=new Map((await store.avatars.list()).map(a=>[a.id,a.id]));
    const copy=remapEdition(decoded,added,known);
    await prepareBrand(copy);
    signal.throwIfAborted();
    await store.brandKits.put(copy);
    return copy.id;
  } catch(error) {
    await Promise.allSettled([...added.values()].map(id => store.assets.remove(id)));
    throw error;
  }
}
