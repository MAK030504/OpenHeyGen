// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { playerFile, preparePlayer, questionTime, type Choice } from './export.ts';
import { bindChoices } from './control.js';

const blob = new Blob(['video'],{type:'video/webm'});
const label = '</script><div>Question</div>';
const prepare = (items: Choice[]) => preparePlayer(blob,5,label,'Side',3,items,async id=>id==='v'?blob:undefined,2.1);

test('rejects invalid times, private links and unavailable branch videos', async () => {
  expect(questionTime(5,1)).toBe(2.5);
  expect(()=>questionTime(5,3,5.1)).toThrow(/inside/);
  await expect(prepare([{id:1,text:'Clip',goal:'Another video',assetId:'missing'}])).rejects.toThrow(/missing/);
  await expect(prepare([{id:1,text:'Read',goal:'A web page',address:'https://secret@example.org'}])).rejects.toThrow(/HTTPS/);
  await expect(prepare([{id:1,text:'Jump',goal:'Next part',time:5}])).rejects.toThrow(/jump/);
});

test('packages branch media once, excludes abandoned links and escapes the payload', async () => {
  const data = await prepare([
    {id:1,text:'Clip',goal:'Another video',assetId:'v',address:'https://private.invalid'},
    {id:2,text:'Repeat',goal:'Another video',assetId:'v'},
    {id:3,text:'Jump',goal:'Next part',time:1.25},
  ]);
  expect(data.clips).toHaveLength(1);
  expect(data.clips[0]).toMatch(/^data:video\/webm/);
  expect(data.choices).toEqual([{text:'Clip',clip:0},{text:'Repeat',clip:0},{text:'Jump',time:1.25}]);
  const output = playerFile(data);
  const html = await new Promise<string>(resolve=>{
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(output);
  });
  expect(html).not.toContain('private.invalid');
  expect(html).not.toContain(label);
  expect(html).toContain('"at":2.1');
  expect(html).toContain('data:video/webm;base64,');
  expect(html).toContain('function bindChoices(root, data)');
  expect(html).not.toContain('export function bindChoices');
});

test('custom timing pauses once, moves focus and honors the selected jump, then rearms on restart', async () => {
  const data = await prepare([{id:1,text:'Jump',goal:'Next part',time:1.25}]);
  const root = document.createElement('main');
  root.innerHTML = '<video></video><section hidden></section><button data-restart>Restart</button><p role="alert"></p>';
  document.body.append(root);
  const video = root.querySelector('video')!;
  Object.defineProperty(video,'readyState',{value:2});
  const play = vi.spyOn(video,'play').mockResolvedValue(undefined);
  vi.spyOn(video,'pause').mockImplementation(()=>{});
  vi.spyOn(video,'load').mockImplementation(()=>{});
  const box = root.querySelector('section')!;
  const release = bindChoices(root,data);
  const seek = (time:number)=>{
    video.currentTime = time;
    video.dispatchEvent(new Event('timeupdate'));
  };
  try {
    seek(2);
    expect(box.hidden).toBe(true);
    seek(2.1);
    expect(box.hidden).toBe(false);
    expect(box.querySelector('h2')!.textContent).toBe(label);
    expect(box.className).toBe('side');
    expect(document.activeElement).toBe(box.querySelector('button'));
    box.querySelector('button')!.click();
    expect(video.currentTime).toBe(1.25);
    expect(play).toHaveBeenCalledOnce();
    seek(2.5);
    expect(box.hidden).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-restart]')!.click();
    seek(2.1);
    expect(box.hidden).toBe(false);
  } finally {
    release();
    root.remove();
  }
});
