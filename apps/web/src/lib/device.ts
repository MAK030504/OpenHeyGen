import type { ImageRunnerStatus } from '@openheygen/contracts';

export type Pair = {token:string; origin:string};
export const DEFAULT_ORIGIN = 'http://127.0.0.1:8789';

/** The launcher injects its session before React loads. Ignore injected data on hosted pages. */
export function launchPair(host: string, raw: unknown): Pair | undefined {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(host) || !raw || typeof raw !== 'object') return;
  const {token,origin} = raw as Partial<Pair>;
  if (typeof token !== 'string' || !token.trim() || /[\r\n]/.test(token)) return;
  if (typeof origin !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) || Number(origin.split(':')[2])>65535) return;
  return {token:token.trim(),origin};
}

export function launched() {
  return launchPair(window.location.origin,(window as Window & {__OPEN_STUDIO__?:unknown}).__OPEN_STUDIO__);
}

/** Old runners may still recommend restricted checkpoints. Make those opt-in only. */
export function automaticImage(pick: ImageRunnerStatus['recommendation'] | undefined) {
  return pick?.id === 'z-image' && pick.name === 'Z-Image Turbo' && pick.license === 'Apache-2.0';
}
export function installed(status: ImageRunnerStatus, selected = '') {
  if (!status.comfy) return '';
  if (selected && status.models.includes(selected)) return selected;
  const pick = status.recommendation;
  if (pick?.installed && automaticImage(pick) && status.models.includes(pick.name)) return pick.name;
  return '';
}

export function modelLabel(name:string) {
  if (name==='sd_xl_base_1.0.safetensors') return 'SDXL Base';
  if (name==='v1-5-pruned-emaonly.safetensors') return 'Stable Diffusion 1.5';
  return name.split(/[\\/]/).at(-1)!.replace(/\.safetensors$/i,'').replaceAll('_',' ');
}
