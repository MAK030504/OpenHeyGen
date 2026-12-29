import type { Asset, Avatar } from '@openheygen/contracts';
import { bindConsent, hasConsent, type StudioStore } from '@openheygen/studio-core';

const prefix='podcast-guest:';
export const guestId=(id:string)=>prefix+id;
export const isGuest=(id:string)=>id.startsWith(prefix);
interface Photo { name:string; mime:string; approved:number; image:string; expires?:number }
async function photograph(id:string,signal?:AbortSignal) {
  const {request}=await import('../../pages/team/client.ts');
  const {name,approved,mime,image,expires}=await request<Photo>('podcast/photo',{id},signal);
  if (!['image/png','image/jpeg','image/webp'].includes(mime)) throw Error('Ask your guest to share a supported portrait.');
  return {name,approved,expires,blob:new Blob([Uint8Array.from(atob(image), c=>c.charCodeAt(0))],{type:mime})};
}

/** Deliberately store only a local reference. The account service authorizes
 * each actual photo read, including a fresh read at export and generation. */
export async function addGuest(store:StudioStore,id:string,signal:AbortSignal) {
  const {name,approved,expires,blob}=await photograph(id,signal);
  const consent=await bindConsent({basis:'permission',attestedAt:approved,expiresAt:expires,
    derivatives:false,sharing:false,note:'Shared podcast portrait'},blob);
  signal.throwIfAborted();
  const avatar:Avatar={id:guestId(id),photoAssetId:guestId(id),name:name+' · podcast guest',
    consent,createdAt:Date.now()};
  await store.avatars.put(avatar);
  return avatar;
}

export function withGuestPortraits(store:StudioStore):StudioStore {
  async function get(id:string):Promise<Asset|undefined> {
    if (!isGuest(id)) return store.assets.get(id);
    const avatar=await store.avatars.get(id);
    if (!avatar || avatar.photoAssetId!==id || !hasConsent(avatar)) return;
    try {
      const {blob,name,approved}=await photograph(id.slice(prefix.length));
      return {id,blob,kind:'image',name,createdAt:approved};
    } catch {
      // Offline, signed out or revoked: never fall back to an old copy.
      return;
    }
  }
  async function list() {
    const local=await store.assets.list();
    for (const avatar of await store.avatars.list()) {
      if (!isGuest(avatar.id)) continue;
      const portrait=await get(avatar.id);
      if (portrait) local.push(portrait);
    }
    return local;
  }
  return {...store, assets:{...store.assets,get,list}};
}
