import { hasConsent } from '@openheygen/studio-core';
import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';
import type { Avatar } from '@openheygen/contracts';
import type { SpeakerFrames, StudioStore } from '@openheygen/studio-core';

export const people = ['Sage', 'Fern', 'Leon', 'Noor', 'Sky', 'Luca', 'Rowan', 'June', 'Amber', 'Elliot', 'Ash', 'Kai'];
export function illustration(avatar: Avatar) {
  const seed = avatar.illustration ?? (avatar.id.startsWith('illustrated-') ? avatar.id.slice(12) : '');
  return people.includes(seed) ? seed : undefined;
}
export function publicPortrait(name: string, pose?: number) {
  return createAvatar(avataaars, {
    seed: 'OpenHeyGen-' + name,
    size: 640,
    backgroundColor: ['dbe8ff', 'ffe3d0', 'eddfff', 'd7f8ee'],
    clothingGraphic: ['bear', 'deer', 'diamond', 'pizza'],
    eyebrows: ['default', 'defaultNatural', 'raisedExcitedNatural'],
    ...(pose === undefined ? { eyes: ['default', 'happy', 'wink'] as const, mouth: ['smile', 'twinkle', 'default'] as const } : {
      eyes: [pose >= 3 ? 'closed' : 'default'] as ('closed' | 'default')[],
      mouth: [(['twinkle', 'default', 'smile'] as const)[pose % 3]!],
    }),
  }).toDataUri();
}
async function picture(name: string, pose?: number) {
  const image = new Image();
  image.src = publicPortrait(name, pose);
  await image.decode();
  return image;
}
export async function speakerFrames(name: string): Promise<SpeakerFrames> {
  if (!people.includes(name)) throw Error('Choose an illustrated presenter.');
  return Promise.all([picture(name, 0), picture(name, 1), picture(name, 2), picture(name, 3), picture(name, 4), picture(name, 5)]);
}
export async function loadIllustration(avatar: Avatar) {
  const name = illustration(avatar);
  return name ? speakerFrames(name) : undefined;
}
export async function saveIllustration(store: StudioStore, name: string, signal: AbortSignal, neutral = false) {
  if (!people.includes(name)) throw Error('Choose an illustrated presenter.');
  const standard = 'illustrated-' + name;
  const prior = await store.avatars.get(standard);
  if (prior && !hasConsent(prior)) throw Error('Review permission for this saved portrait in Portrait permissions first.');
  if (prior?.consent.basis === 'synthetic') {
    return prior.id;
  }
  const image = await picture(name, neutral ? 0 : undefined);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 640;
  canvas.getContext('2d')!.drawImage(image, 0, 0, 640, 640);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Cannot draw this avatar.'))), 'image/png'),
  );
  signal.throwIfAborted();
  const asset = await store.addAsset({ name, blob, kind: 'image' });
  try {
    const id = prior ? crypto.randomUUID() : standard;
    await store.avatars.put({
      id, name, illustration: name, photoAssetId: asset.id, createdAt: Date.now(),
      consent: { basis: 'synthetic', attestedAt: Date.now(), note: 'DiceBear Avataaars by Pablo Stanley, free for personal and commercial use.' },
    });
    return id;
  } catch (error) {
    await store.assets.remove(asset.id);
    throw error;
  }
}
