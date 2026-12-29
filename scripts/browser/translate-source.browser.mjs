import { readFile } from 'node:fs/promises';
import { button, createVideo, expect, test } from './fixtures.mjs';

const file = 'docs/local-runs/postcard.mp4';
const subtitle = {
  name: 'cue.srt', mimeType: 'text/plain',
  buffer: Buffer.from('1\n00:00:00,875 --> 00:00:02,312\nTake a quiet moment.\n')
};
async function check(page) {
  const player = page.getByRole('region',{name:'Source video'}).locator('video');
  await expect(player).toHaveJSProperty('videoWidth',1280);
  await button(page,'Check source timing').click();
  await expect(page.getByText(/frames · source timestamps · Audio starts/)).toBeVisible();
  await page.getByLabel('Import subtitles or script').setInputFiles(subtitle);
  await button(page,'Cue 1').click();
  await expect.poll(()=>player.evaluate(v=>v.currentTime)).toBeCloseTo(.875,3);
  const event = page.waitForEvent('download');
  await button(page,'Download SRT').click();
  const result = await readFile(await (await event).path(),'utf8');
  expect(result.trim()).toBe(subtitle.buffer.toString().trim());
}
for (const width of [1440,390]) test('translation source keeps exact cue times at '+width,async ({page})=>{
  await page.setViewportSize({width,height:860});
  await page.goto('./#/translate');
  for(const name of ['Browse local files','Select a library video','Select an existing project','Paste the address of a video'])
    await expect(button(page,name)).toBeVisible();
  const layout = () => page.evaluate(()=>document.documentElement.scrollWidth);
  expect(await layout()).toBe(width);
  if(process.env.RECORD_TRANSLATE==='yes') await page.screenshot({path:'docs/screens/translate-empty-'+width+'.jpg',quality:88});
  const chooser = page.waitForEvent('filechooser');
  await button(page,'Browse local files').click();
  await (await chooser).setFiles(file);
  await check(page);
  expect(await layout()).toBe(width);
  await expect.poll(()=>page.locator('.tr-card video').evaluate(v=>!v.seeking && v.readyState >= 2)).toBe(true);
  await page.locator('.tr-form').evaluate(form=>form.scrollIntoView({block:'start'}));
  if(process.env.RECORD_TRANSLATE==='yes') await page.screenshot({path:'docs/screens/translate-loaded-'+width+'.jpg',quality:88});
});

test('library, direct HTTPS and project sources keep the original separate',async({page})=>{
  test.setTimeout(60000);
  await page.goto('./#/translate');
  await expect(button(page,'Select a library video')).toBeVisible();
  const bytes = await readFile(file);
  await page.evaluate(raw=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('ov-studio');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result, tx=db.transaction('assets','readwrite');
      const blob=new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:'video/mp4'});
      tx.objectStore('assets').put({id:'approved',kind:'video',name:'Quiet coast',createdAt:Date.now(),blob});
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onerror=()=>reject(tx.error);
    };
  }),bytes.toString('base64'));
  await page.reload();
  await button(page,'Select a library video').click();
  await button(page,/Quiet coast/).click();
  await check(page);
  await button(page,'Choose something else').click();
  page.once('dialog',d=>d.accept('http://example.test/video.mp4'));
  await button(page,'Paste the address of a video').click();
  await expect(page.getByText(/Use a direct HTTPS/)).toBeVisible();
  const url='https://example.test/video.mp4';
  await page.route(url,route=>route.fulfill({body:bytes,contentType:'video/mp4',headers:{'access-control-allow-origin':'*'}}));
  page.once('dialog',d=>d.accept(url));
  await button(page,'Paste the address of a video').click();
  await check(page);
  await page.goto('./');
  await createVideo(page,'First scene.\n\nSecond scene.');
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  const id = page.url().split('/').pop();
  await page.goto('./#/translate');
  await button(page,'Select an existing project').click();
  await page.locator('.tr-list button').click();
  await expect(page).toHaveURL(new RegExp('project='+id));
  await expect(page.getByRole('region',{name:'Chosen project'})).toContainText('2 scenes');
});
