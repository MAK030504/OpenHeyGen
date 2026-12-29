import control from './control.js?raw';
import { page, dataUrl } from '../common/html.ts';
export interface Choice {
  id: number;
  text: string;
  goal: string;
  address?: string;
  assetId?: string;
  time?: number;
}
export async function preparePlayer(
  blob: Blob,
  duration: number,
  ask: string,
  side: string,
  when: number,
  list: Choice[],
  get: (id: string) => Promise<Blob | undefined>,
) {
  if (!list.length || !ask.trim() || list.some((c) => !c.text.trim())) throw Error('Write a question and a label for each choice.');
  let size = blob.size;
  const choices = [];
  for (const c of list) {
    if (c.goal === 'A web page') {
      try {
        const url = new URL(c.address ?? '');
        if (url.protocol !== 'https:' || url.username || url.password) throw Error();
      } catch { throw Error('Use an HTTPS address without account details for each web link.'); }
    }
    if (c.goal === 'Next part' && (!Number.isFinite(c.time ?? 0) || (c.time ?? 0) < 0 || (c.time ?? 0) >= duration))
      throw Error('Choose a time within the video.');
    const file = c.goal === 'Another video' ? await get(c.assetId ?? '') : undefined;
    if (c.goal === 'Another video' && !file) throw Error('Choose the next video from the library.');
    size += file?.size ?? 0;
    if (size > 100 * 1024 ** 2) throw Error('Use up to 100 MB of video per interactive player.');
    choices.push({ text:c.text, goal:c.goal, time:c.goal === 'Next part' ? c.time : undefined,
      address:c.goal === 'A web page' ? c.address : undefined, url: file ? await dataUrl(file) : undefined });
  }
  return { url: await dataUrl(blob), choices, ask, side, when };
}

export type Player = Awaited<ReturnType<typeof preparePlayer>>;

export function playerFile(data:Player) {
  return page(
    'Viewer choices',
    '<video controls playsinline tabindex="0"></video><section hidden></section><button data-restart>Restart</button><p role="alert"></p>',
    data, control.replace('export function bindChoices', 'function bindChoices') + '\nbindChoices(document.querySelector("main"),data);'
  );
}

export async function exportPlayer(...args:Parameters<typeof preparePlayer>) {
  return playerFile(await preparePlayer(...args));
}
