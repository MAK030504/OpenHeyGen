import type { Avatar } from '@openheygen/contracts';
import { examplePicture } from '../../modules/common/example-picture.ts';

/** Bundled previews never become a project asset until the user confirms the portrait. */
export const starters = [
  { id: 'mina', name: 'Mina', photo: './presenters/mina.avif' },
  { id: 'ellis', name: 'Ellis', photo: './presenters/ellis.avif' },
  { id: 'jo', name: 'Jo', photo: './presenters/jo.avif' },
  { id: 'amara', name: 'Amara', photo: './presenters/amara.avif' },
  { id: 'tomas', name: 'Tomas', photo: './presenters/tomas.avif' },
  { id: 'yuki', name: 'Yuki', photo: './presenters/yuki.avif' },
  { id: 'dev', name: 'Dev', photo: './presenters/dev.avif' },
  { id: 'rosa', name: 'Rosa', photo: './presenters/rosa.avif' },
  { id: 'malik', name: 'Malik', photo: './presenters/malik.avif' },
  { id: 'freya', name: 'Freya', photo: './presenters/freya.avif' },
  { id: 'omar', name: 'Omar', photo: './presenters/omar.avif' },
  { id: 'linh', name: 'Linh', photo: './presenters/linh.avif' },
  { id: 'sol', name: 'Sol', photo: './presenters/sol.avif' },
  { id: 'walter', name: 'Walter', photo: './presenters/walter.avif' },
  { id: 'noa', name: 'Noa', photo: './presenters/noa.avif' },
] as const;
export type Starter = typeof starters[number];

export function availableStarters(avatars: Avatar[]) {
  return starters.filter((person) => !avatars.some((avatar) => avatar.starterId === person.id));
}

export async function starterPhoto(person: Starter, signal: AbortSignal): Promise<Blob> {
  return examplePicture(person.photo, signal).catch((error) => {
    signal.throwIfAborted();
    throw new Error('The starter photo could not be loaded. Reload the page and try again.', { cause: error });
  });
}
