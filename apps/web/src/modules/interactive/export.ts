import { page, dataUrl } from '../common/html.ts';

export const goals = ['Next part', 'Another video', 'A web page', 'End of the video'];
export const timings = ['At the start', 'In the middle', 'At the end', 'Custom time'];
export interface Choice {
  id: number;
  text: string;
  goal: string;
  address?: string;
  assetId?: string;
  time?: number;
}

function link(raw = '') {
  try {
    const url = new URL(raw.trim());
    if (/^https:\/\//i.test(raw.trim()) && url.protocol === 'https:' && !url.username && !url.password)
      return url.href;
  } catch { /* Report invalid and incomplete addresses alike. */ }
  throw Error('Use an HTTPS web address without a username or password.');
}

export function questionTime(duration: number, when: number, second = 0) {
  if (!Number.isFinite(duration) || duration <= 0) throw Error('Choose a playable video.');
  if (when === 0) return 0;
  if (when === 1) return duration / 2;
  if (when === 2) return duration;
  if (when === 3 && Number.isFinite(second) && second >= 0 && second <= duration) return second;
  throw Error('Set the question time inside the video.');
}

interface Destination { text: string; time?: number; address?: string; end?: boolean; clip?: number }
export interface PlayerData { url: string; choices: Destination[]; clips: string[]; ask: string; side: string; at: number; duration: number }

export async function preparePlayer(
  blob: Blob,
  duration: number,
  ask: string,
  side: string,
  when: number,
  list: Choice[],
  get: (id: string) => Promise<Blob | undefined>,
  second = 0,
) {
  const at = questionTime(duration, when, second);
  if (!ask.trim() || !list.length || list.some(c => !c.text.trim() || !goals.includes(c.goal)))
    throw Error('Write a question and a label for each choice.');
  const check = (source: Blob) => {
    size += source.size;
    if (!source.size || !source.type.startsWith('video/')) throw Error('Choose a playable video.');
    if (size > 100 * 1024 ** 2) throw Error('Use up to 100 MB of video per interactive player.');
  };
  let size = 0;
  check(blob);
  const choices: Destination[] = [];
  const clips: string[] = [];
  const indices = new Map<string, number>();
  for (const {goal, text, address, time = 0, assetId} of list) {
    // Only include the active destination. Never publish abandoned links or library identifiers.
    if (goal === 'A web page') choices.push({text, address: link(address)});
    if (goal === 'End of the video') choices.push({text, end:true});
    if (goal === 'Next part') {
      if (!Number.isFinite(time) || time < 0 || time >= duration)
        throw Error('Choose a jump time before the end of the video.');
      choices.push({text, time});
    }
    if (goal === 'Another video') {
      if (!assetId) throw Error('Choose the next video from the library.');
      if (!indices.has(assetId)) {
        const file = await get(assetId);
        if (!file) throw Error('This video is missing. Choose another library video.');
        check(file);
        indices.set(assetId, clips.length);
        clips.push(await dataUrl(file));
      }
      choices.push({text, clip: indices.get(assetId)});
    }
  }
  return { url: await dataUrl(blob), choices, clips, ask, side, at, duration };
}

/** Self-contained so the saved page uses the exact same controls as the in-app preview. */
export function attachPlayer(root: HTMLElement, data: PlayerData) {
  const video = root.querySelector('video')!;
  const box = root.querySelector('section')!;
  const question = box.querySelector('h2')!;
  const restart = root.querySelector<HTMLButtonElement>('[data-restart]')!;
  const status = root.querySelector<HTMLElement>('[role=status]')!;
  let asked = false;
  question.textContent = data.ask;
  box.className = data.side.toLowerCase();
  box.style.maxHeight = '100%';
  box.style.overflow = 'auto';
  function show() {
    if (asked) return;
    asked = true;
    video.pause();
    video.controls = false;
    box.hidden = false;
    box.querySelector<HTMLElement>('button,a')!.focus();
  }
  function begin() {
    asked = false;
    box.hidden = true;
    status.textContent = '';
    video.onloadedmetadata = null;
    video.pause();
    video.src = data.url;
    video.controls = true;
    if (!data.at) show();
  }
  restart.onclick = begin;
  video.onerror = () => { status.textContent = 'This video cannot play here. Try a different browser.'; };
  video.ontimeupdate = () => {
    if (data.at < data.duration && video.currentTime >= data.at) show();
  };
  video.onended = show;
  function choose(item: Destination) {
    box.hidden = true;
    video.controls = true;
    if (item.end) {
      if (Number.isFinite(video.duration)) video.currentTime = video.duration;
      else video.onloadedmetadata = () => {
        video.onloadedmetadata = null;
        video.currentTime = video.duration;
      };
      restart.focus();
      return;
    }
    if (item.clip !== undefined) video.src = data.clips[item.clip]!;
    else video.currentTime = item.time!;
    video.focus();
    video.play().catch(error => {
      if (error.name !== 'AbortError') status.textContent = 'Press play to continue.';
    });
  }
  const choices = data.choices.slice();
  if (choices.every(item=>item.address)) {
    const end = data.at === data.duration;
    choices.push({text:end?'Replay':'Continue',time:end?0:data.at});
  }
  for (const item of choices) {
    const button = document.createElement(item.address ? 'a' : 'button');
    button.textContent = item.text;
    if (button instanceof HTMLAnchorElement) {
      button.href = item.address!;
      button.target = '_blank';
      button.rel = 'noopener noreferrer';
    } else button.onclick = () => choose(item);
    box.append(button);
  }
  begin();
  return () => {
    video.pause();
    video.onloadedmetadata = video.onerror = video.ontimeupdate = video.onended = null;
    restart.onclick = null;
    box.replaceChildren(question);
    video.removeAttribute('src');
    video.load();
  };
}

export function exportPlayer(data: PlayerData) {
  return page(
    'Viewer choices',
    '<video controls playsinline></video><section hidden aria-labelledby="question"><h2 id="question"></h2></section><button data-restart>Restart</button><p role="status"></p>',
    data,
    '(' + attachPlayer.toString() + ')(document.querySelector("main"),data);',
  );
}
