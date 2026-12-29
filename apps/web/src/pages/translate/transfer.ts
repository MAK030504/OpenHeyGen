import type { Media } from '../../modules/common/files.tsx';
import { go } from '../../router.ts';

// No file data or remote URL goes in history or persistent storage.
let next: { media: Media; language?: string; subtitles?: string } | undefined;
export function handVideo(media: Media, language?: string, subtitles?: string) {
  next = { media, language, subtitles };
  go('translate');
}
export const pendingVideo = () => next;
export function forgetVideo() { next = undefined; }
