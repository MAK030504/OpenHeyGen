import { page, dataUrl } from '../common/html.ts';
export interface Choice {
  id: number;
  text: string;
  goal: string;
  address?: string;
  assetId?: string;
  time?: number;
}
export async function exportPlayer(
  blob: Blob,
  duration: number,
  ask: string,
  side: string,
  when: number,
  list: Choice[],
  get: (id: string) => Promise<Blob | undefined>,
) {
  if (!ask.trim() || list.some((c) => !c.text.trim())) throw Error('Write a question and a label for each choice.');
  let size = blob.size;
  const choices = [];
  for (const c of list) {
    if (c.goal === 'A web page' && !/^https:\/\//i.test(c.address ?? '')) throw Error('Use an HTTPS address for each web link.');
    if (c.goal === 'Next part' && (!Number.isFinite(c.time ?? 0) || (c.time ?? 0) < 0 || (c.time ?? 0) >= duration))
      throw Error('Choose a time within the video.');
    const file = c.goal === 'Another video' ? await get(c.assetId ?? '') : undefined;
    if (c.goal === 'Another video' && !file) throw Error('Choose the next video from the library.');
    size += file?.size ?? 0;
    if (size > 100 * 1024 ** 2) throw Error('Use up to 100 MB of video per interactive player.');
    choices.push({ ...c, url: file ? await dataUrl(file) : undefined });
  }
  return page(
    'Interactive video',
    '<video id="player" controls playsinline></video><section hidden id="box"><h2 id="question"></h2></section><button id="restart">Restart</button>',
    { url: await dataUrl(blob), choices, ask, side, when },
    `
 const v=get('player'),box=get('box');let asked=false;
 get('question').textContent=data.ask;box.className=data.side.toLowerCase();
 function show(){if(asked)return;asked=true;v.pause();v.controls=false;box.hidden=false}
 function begin(){asked=false;box.hidden=true;v.src=data.url;v.controls=true;if(!data.when)show();}
 get('restart').onclick=begin;
 v.ontimeupdate=()=>{if(data.when===1&&v.currentTime>=v.duration/2)show()};
 v.onended=()=>{if(data.when===2)show()};
 for(const item of data.choices){const b=document.createElement('button');b.textContent=item.text;b.onclick=()=>{
 if(item.goal==='A web page'){window.open(item.address,'_blank','noopener,noreferrer');return}
 box.hidden=true;v.controls=true;
 if(item.goal==='End of the video'){v.currentTime=v.duration;return}
 if(item.url)v.src=item.url;else v.currentTime=item.time||0;
 v.play().catch(()=>{});
 };box.append(b)}
 begin();`,
  );
}
