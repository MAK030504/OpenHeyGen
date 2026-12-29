/** Plays one sound at a time across the studio: voice samples, recordings and music. */
import { useSyncExternalStore } from 'react';

let playing: string | null = null; let audio: HTMLAudioElement | null = null; let url: string | null = null;
const listeners = new Set<() => void>();
const set = (key: string | null) => { playing = key; for (const fn of listeners) fn(); };

export function stopSound(): void {
  audio?.pause(); audio = null;
  if (url) URL.revokeObjectURL(url);
  url = null;
  if (playing !== null) set(null);
}
export function stopSoundFor(key: string): void {
  if (playing === key) stopSound();
}
/** Rejects when the browser cannot play the file. */
export async function playSound(key: string, source: Blob | string, volume = 1): Promise<void> {
  stopSound();
  if (typeof source !== 'string') url = URL.createObjectURL(source);
  const el = audio = new Audio(url ?? source as string);
  el.volume = Math.min(1, Math.max(0, volume));
  el.onended = () => { if (audio === el) stopSound(); };
  set(key);
  try { await el.play(); } catch (e) {
    // Another sound took over, which is not an error.
    if (audio !== el) return;
    stopSound(); throw new Error('This sound could not be played in your browser. Check your sound settings, then try again.', { cause: e });
  }
}
export function usePlaying(key: string): boolean { return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => playing === key); }
