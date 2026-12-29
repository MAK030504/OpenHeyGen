import type { MusicTrack } from '@openheygen/contracts';
import { videoAt, videoDefaults } from './video-timing.ts';

/** One timing rule for preview, seeking and export, using the clip player's loop math. */
export function musicWindow(track: MusicTrack, audioSeconds: number, from: number, duration: number) {
  const audio = videoDefaults(audioSeconds);
  if (!audio) return null;
  const start = Math.max(0, track.startSec ?? 0);
  const at = Math.max(from, start);
  if (!Number.isFinite(at) || at >= duration) return null;
  const loop = track.loop ?? true;
  const { offset, frozen } = videoAt({ ...audio, loop }, at - start);
  if (frozen) return null;
  const length = loop ? duration - at : Math.min(duration - at, audioSeconds - offset);
  return { delay: at - from, length, offset, loop };
}
