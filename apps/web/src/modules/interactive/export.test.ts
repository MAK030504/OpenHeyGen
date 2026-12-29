// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { exportPlayer, preparePlayer, questionTime, type Choice } from './export.ts';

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
  const output = exportPlayer(data);
  const html = await new Promise<string>(resolve=>{
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(output);
  });
  expect(html).not.toContain('private.invalid');
  expect(html).not.toContain(label);
  expect(html).toContain('"at":2.1');
  expect(html).toContain('data:video/webm;base64,');
});
