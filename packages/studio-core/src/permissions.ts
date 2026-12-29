import { Ability } from '@casl/ability';
import type { Asset, Avatar, Consent, Project } from '@openheygen/contracts';
import type { StudioStore } from './api.ts';
import { hashBlob } from './hash.ts';

export type MediaAction = 'use' | 'derive' | 'share';
type Permission = { consent?: Consent };
type References = { avatars: string[]; recordings: string[] };

/** Apply the same policy to cached and newly generated material. A general attestation
 * for a person is limited to animation unless other uses were explicitly reviewed. */
export function permitted({ consent }: Permission, action: MediaAction, now = Date.now()) {
  const rules = new Ability<[MediaAction, 'media']>();
  if (consent && ['self', 'permission', 'synthetic'].includes(consent.basis) &&
      Number.isFinite(consent.attestedAt) && consent.attestedAt > 0 && consent.attestedAt <= now &&
      (consent.expiresAt === undefined || (Number.isFinite(consent.expiresAt) && consent.expiresAt > now))) {
    const actions: MediaAction[] = ['use'];
    const illustrated = consent.basis === 'synthetic';
    if (consent.derivatives ?? illustrated) actions.push('derive');
    if (consent.sharing ?? illustrated) actions.push('share');
    rules.update([{action: actions, subject:'media'}]);
  }
  return rules.can(action, 'media');
}

export const bindConsent = async (consent: Consent, blob: Blob): Promise<Consent> =>
  ({ ...consent, mediaDigest: await hashBlob(blob) });

export async function checkPermission(store: StudioStore, item: Avatar | Asset, action: MediaAction = 'use') {
  const portrait = 'photoAssetId' in item;
  const current = await (portrait ? store.avatars.get(item.id) : store.assets.get(item.id));
  const error = () => Error('Review permission for ' + item.name + ' in Avatars → Permissions before continuing.');
  if (!current || !permitted(current, action) || current.consent?.attestedAt !== item.consent?.attestedAt ||
      (portrait && (!('photoAssetId' in current) || current.photoAssetId !== item.photoAssetId))) throw error();
  if (current.consent?.mediaDigest) {
    const asset = 'photoAssetId' in current ? await store.assets.get(current.photoAssetId) : current;
    if (!asset || await hashBlob(asset.blob) !== current.consent.mediaDigest) throw error();
  }
  // A new look has its own scope, but withdrawal of the source also stops derivatives.
  const seen = new Set([current.id]);
  let source = current.consent?.derivedFrom;
  while (source) {
    if (seen.has(source)) throw error();
    seen.add(source);
    const parent = await (portrait ? store.avatars.get(source) : store.assets.get(source));
    if (!parent || !permitted(parent, 'derive') || (action === 'share' && !permitted(parent, 'share'))) throw error();
    source = parent.consent?.derivedFrom;
  }
}

export function references(project: Pick<Project, 'scenes'>): References {
  return {
    avatars: [...new Set(project.scenes.flatMap(s => s.avatarId ? [s.avatarId] : []))],
    recordings: [...new Set(project.scenes.flatMap(s => s.audioAssetId ? [s.audioAssetId] : []))],
  };
}

export async function checkReferences(store: StudioStore, refs: References, action: MediaAction = 'use') {
  for (const id of refs.avatars) {
    const portrait = await store.avatars.get(id);
    if (!portrait) throw Error('A presenter has been removed. Replace the presenter first.');
    await checkPermission(store, portrait, action);
  }
  for (const id of refs.recordings) {
    const recording = await store.assets.get(id);
    if (!recording) throw Error('A recording has been removed. Replace the recording first.');
    await checkPermission(store, recording, action);
  }
}
