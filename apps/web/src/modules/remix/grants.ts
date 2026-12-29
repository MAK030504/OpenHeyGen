import type { Asset, Avatar } from '@openheygen/contracts';
import { bindConsent, checkPermission, permitted, references, type StudioStore } from '@openheygen/studio-core';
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

export type SourceIds = ReturnType<typeof references>;
export type Review = {
  expires: number;
  verify: () => Promise<void>;
  refresh?: () => Promise<void>;
};
type Options = {
  recording?: Blob;
  share?: boolean;
  // Only identifiers survive a save or undo. A deleted source must not turn
  // into a new untracked upload when the same draft is opened again.
  sources?: WeakMap<Blob, SourceIds>;
};

/** Local changes require edit rights. Sending the files to fal also requires sharing rights. */
export async function reviewReferences(store: StudioStore, people: Reference[], clip: Media, signal: AbortSignal,
  { recording, share = people.length > 0, sources }: Options = {}): Promise<Review> {
  const known = sources?.get(clip.blob);
  const portraits = new Set(known?.avatars), recordings = new Set(known?.recordings);
  const replacements = new Set<string>();
  if (people.length) {
    const avatars = await store.avatars.list();
    for (const person of people) {
      if (!person.agreed || !person.portrait) throw Error('Confirm permission for each portrait first.');
      const { blob } = person.portrait;
      const matches = new Set(sources?.get(blob)?.avatars);
      const { mediaDigest } = await bindConsent({ basis: 'permission', attestedAt: Date.now() }, blob);
      for (const avatar of avatars) {
        signal.throwIfAborted();
        if (avatar.consent?.mediaDigest === mediaDigest) matches.add(avatar.id);
        // Withdrawal clears mediaDigest. Compare the saved photo too, including
        // legacy avatars and records whose underlying photo has been replaced.
        else {
          const asset = await store.assets.get(avatar.photoAssetId);
          if (asset && await sameFile(asset.blob, blob, signal)) matches.add(avatar.id);
          else if (matches.has(avatar.id)) throw Error('A saved portrait changed. Choose the current photo again.');
        }
      }
      sources?.set(blob, { avatars: [...matches], recordings: [] });
      for (const id of matches) replacements.add(id);
    }
  }

  // A dub may be a recording or an exported video whose soundtrack is reused.
  if (recording && !recording.type.startsWith('video/')) {
    const linked = new Set((await store.projects.list()).flatMap(project => references(project).recordings));
    for (const asset of await store.assets.list()) {
      signal.throwIfAborted();
      if (asset.kind === 'audio' && (asset.consent || linked.has(asset.id)) &&
          await sameFile(asset.blob, recording, signal)) recordings.add(asset.id);
    }
  }
  for (const video of await store.exports.list()) {
    signal.throwIfAborted();
    const source = await store.assets.get(video.assetId);
    if (!source || !(await sameFile(source.blob, clip.blob, signal) ||
        recording && await sameFile(source.blob, recording, signal))) continue;
    let refs = video.permissions;
    if (!refs && video.projectId) {
      const project = await store.projects.get(video.projectId);
      if (!project) throw Error('Source permissions are missing. Export the original project again.');
      refs = references(project);
    }
    refs?.avatars.forEach(id => portraits.add(id));
    refs?.recordings.forEach(id => recordings.add(id));
  }
  sources?.set(clip.blob, { avatars: [...portraits], recordings: [...recordings] });
  for (const id of replacements) portraits.add(id);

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

  // A caller can reuse the review in a later job with its own abort signal.
  const verify = async () => {
    for (const record of records) {
      await checkPermission(store, record, 'derive');
      if (share) await checkPermission(store, record, 'share');
    }
    if (Date.now() >= expires) throw Error('Permission expired. Review it in Avatars before trying again.');
  };
  await verify();
  signal.throwIfAborted();
  // Store subscriptions are local to this tab. Check the other tabs' edits
  // while a job runs without repeatedly hashing an entire recording.
  const refresh = async () => {
    for (const record of records) {
      const current = await ('photoAssetId' in record ? store.avatars : store.assets).get(record.id);
      if (!current || current.consent?.attestedAt !== record.consent?.attestedAt ||
          !permitted(current, 'derive') || (share && !permitted(current, 'share'))) {
        throw Error('Permission changed. Review it in Avatars before continuing.');
      }
    }
  };
  return { expires, verify, refresh: records.length ? refresh : undefined };
}

/** Check other tabs on refocus. Unrelated library writes, including Save to library,
 * do not end a valid grant. Long permission periods need more than one timer. */
export function watchReview(store: StudioStore, review: Review, revoke: () => void) {
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let poll: ReturnType<typeof setTimeout> | undefined;
  const refresh = async () => {
    if (!active || !review.refresh) return;
    try { await review.refresh(); }
    catch { if (active) revoke(); return; }
    if (active) poll = setTimeout(refresh, 2500);
  };
  const check = () => void review.verify().catch(() => { if (active) revoke(); });
  const schedule = () => {
    const left = review.expires - Date.now();
    if (left <= 0) revoke();
    else if (Number.isFinite(left)) timer = setTimeout(schedule, Math.min(2147483647, left));
  };
  schedule();
  if (review.refresh) poll = setTimeout(refresh, 2500);
  const unsubscribe = store.subscribe(name => {
    if (name === 'avatars' || name === 'assets') check();
  });
  window.addEventListener('focus', check);
  return () => {
    active = false;
    clearTimeout(timer);
    clearTimeout(poll);
    unsubscribe();
    window.removeEventListener('focus', check);
  };
}
