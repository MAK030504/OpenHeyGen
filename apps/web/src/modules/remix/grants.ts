import type { Asset, Avatar } from '@openheygen/contracts';
import { bindConsent, checkPermission, references, type StudioStore } from '@openheygen/studio-core';
import type { Reference } from '../common/face-edit.tsx';
import type { Media } from '../common/files.tsx';
import { mediaTimes } from '../common/media-times.ts';

/** Permission is for the current assignment only. Drafts never carry a grant. */
export function clearGrants(people: Reference[]): Reference[] {
  return people.map(({ id, target, portrait }) => ({ id, target, portrait }));
}

export async function checkFrameRate(clip: Media, signal: AbortSignal) {
  const { frames } = await mediaTimes(await clip.blob.arrayBuffer());
  signal.throwIfAborted();
  // Presentation timestamps avoid including any leading audio or trailing silence.
  const rate = (frames.length - 1) / (frames.at(-1)! - frames[0]!);
  if (!(rate >= 24 - 0.001 && rate <= 60 + 0.001)) {
    throw Error('Choose a clip recorded at 24–60 frames per second with a readable frame rate.');
  }
}

// An upload and a library pick can refer to the same export. Compare in chunks
// because a clip can be hundreds of MB and IndexedDB returns new Blob objects.
async function sameFile(a: Blob, b: Blob, signal: AbortSignal) {
  if (a.size !== b.size) return false;
  const chunk = 1024 * 1024;
  for (let offset = 0; offset < a.size; offset += chunk) {
    signal.throwIfAborted();
    const bytes = async (blob: Blob) => new Uint8Array(await blob.slice(offset, offset + chunk).arrayBuffer());
    const [left, right] = await Promise.all([bytes(a), bytes(b)]);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  }
  return true;
}

export type Review = { expires: number; verify: () => Promise<void> };

/** Local changes require edit rights. Sending the files to fal also requires sharing rights. */
export async function reviewReferences(store: StudioStore, people: Reference[], clip: Media, signal: AbortSignal): Promise<Review> {
  const portraits = new Set<string>(), recordings = new Set<string>();
  if (people.length) {
    const avatars = await store.avatars.list();
    for (const person of people) {
      if (!person.agreed || !person.portrait) throw Error('Confirm permission for each portrait first.');
      const { blob } = person.portrait;
      const { mediaDigest } = await bindConsent({ basis: 'permission', attestedAt: Date.now() }, blob);
      for (const avatar of avatars) {
        signal.throwIfAborted();
        if (avatar.consent?.mediaDigest === mediaDigest) portraits.add(avatar.id);
        // Withdrawal clears mediaDigest. Compare the saved photo too, including
        // legacy avatars and records whose underlying photo has been replaced.
        else {
          const asset = await store.assets.get(avatar.photoAssetId);
          if (asset && await sameFile(asset.blob, blob, signal)) portraits.add(avatar.id);
        }
      }
    }
  }

  for (const video of await store.exports.list()) {
    signal.throwIfAborted();
    const source = await store.assets.get(video.assetId);
    if (!source || !(await sameFile(source.blob, clip.blob, signal))) continue;
    let refs = video.permissions;
    if (!refs && video.projectId) {
      const project = await store.projects.get(video.projectId);
      if (!project) throw Error('Source permissions are missing. Export the original project again.');
      refs = references(project);
    }
    refs?.avatars.forEach(id => portraits.add(id));
    refs?.recordings.forEach(id => recordings.add(id));
  }

  // Include the whole chain so an earlier expiry on the original portrait
  // invalidates a derived look, even while a provider job is in progress.
  const records: (Avatar | Asset)[] = [];
  let expires = Infinity;
  for (const [ids, collection] of [[portraits, store.avatars], [recordings, store.assets]] as const) {
    for (const id of ids) {
      signal.throwIfAborted();
      const item = await collection.get(id);
      if (!item) throw Error('A presenter or recording was removed. Choose another clip or portrait.');
      records.push(item);
      if (item.consent?.derivedFrom) ids.add(item.consent.derivedFrom);
      expires = Math.min(expires, item.consent?.expiresAt ?? Infinity);
    }
  }

  const verify = async () => {
    for (const record of records) {
      await checkPermission(store, record, 'derive');
      if (people.length) await checkPermission(store, record, 'share');
    }
    if (Date.now() >= expires) throw Error('Permission expired. Review it in Avatars before trying again.');
  };
  await verify();
  signal.throwIfAborted();
  return { expires, verify };
}

/** Check other tabs on refocus. Unrelated library writes, including Save to library,
 * do not end a valid grant. Long permission periods need more than one timer. */
export function watchReview(store: StudioStore, review: Review, revoke: () => void) {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => void review.verify().catch(() => { if (active) revoke(); });
  const schedule = () => {
    const left = review.expires - Date.now();
    if (left <= 0) revoke();
    else if (Number.isFinite(left)) timer = setTimeout(schedule, Math.min(2147483647, left));
  };
  schedule();
  const unsubscribe = store.subscribe(name => {
    if (name === 'avatars' || name === 'assets') check();
  });
  window.addEventListener('focus', check);
  return () => {
    active = false;
    clearTimeout(timer);
    unsubscribe();
    window.removeEventListener('focus', check);
  };
}
