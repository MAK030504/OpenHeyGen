import type { Media } from '../../modules/common/files.tsx';
import { go } from '../../router.ts';

// No file data or remote URL goes in history or persistent storage.
let next: { media: Media; language: string } | undefined;
export function handVideo(media: Media, language: string) {
  next = { media, language };
  go('translate');
}
export const pendingVideo = () => next;
export function forgetVideo() { next = undefined; }
