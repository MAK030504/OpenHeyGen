import type { Asset, Avatar, Consent } from '@openheygen/contracts';
import { bindConsent, type StudioStore } from '@openheygen/studio-core';

type Subject = Avatar | Asset;

/** A review is tied to these bytes, not a display name. Evidence stays with the reviewer. */
export async function reviewPermission(store: StudioStore, item: Subject, grant: Consent | null, evidence?: File) {
  const portrait = 'photoAssetId' in item;
  const media = portrait ? await store.assets.get(item.photoAssetId) : item;
  if (!media && grant) throw Error('The media was removed. Add it again before reviewing permissions.');
  if (grant?.basis === 'permission' && (grant.sharing || grant.derivatives) && (!evidence?.size || !grant.note))
    throw Error('Name the person who gave permission and choose the release you reviewed.');
  if (evidence && evidence.size > 20 * 1024 ** 2) throw Error('Choose a release smaller than 20 MB.');
  const next: Consent = grant ? await bindConsent(grant, media!.blob) :
    { basis: item.consent?.basis ?? 'permission', attestedAt: 0 };
  if (item.consent?.derivedFrom) next.derivedFrom = item.consent.derivedFrom;
  if (evidence && grant) next.proofDigest = (await bindConsent(grant, evidence)).mediaDigest;
  const current = await (portrait ? store.avatars.get(item.id) : store.assets.get(item.id));
  if (!current || current.consent?.attestedAt !== item.consent?.attestedAt || current.createdAt !== item.createdAt ||
      (portrait && (!('photoAssetId' in current) || item.photoAssetId !== current.photoAssetId)))
    throw Error('This record changed. Reopen Permissions to see the latest version.');
  if ('photoAssetId' in current) await store.avatars.put({ ...current, consent: next });
  else await store.assets.put({ ...current, consent: next });
}
