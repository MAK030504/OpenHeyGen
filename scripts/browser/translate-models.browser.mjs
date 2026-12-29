import { test, expect } from '@playwright/test';
import { button } from './fixtures.mjs';

test.skip(process.env.REAL_TRANSLATE !== '1','Opt in to downloading free model files.');
async function source(page) {
  test.setTimeout(300000);
  page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
  page.on('requestfailed',r=>console.error(r.url().split('?')[0],r.failure()?.errorText));
  await page.goto('./#/translate');
  const chooser = page.waitForEvent('filechooser');
  await button(page,'Browse local files').click();
  await (await chooser).setFiles('docs/local-runs/postcard.mp4');
  await expect(button(page,'Automatic transcription')).toBeVisible();
}

test('Whisper Tiny detects English, shows word offsets, cancels and runs again offline',async({page})=>{
  await source(page);
  page.on('dialog',d=>d.accept());
  await button(page,'Automatic transcription').click();
  await button(page,'Cancel transcription').click();
  await expect(page.locator('.tr-words')).toHaveCount(0);
  await button(page,'Automatic transcription').click();
  const words = page.locator('.tr-words');
  const finish = () => expect(button(page,'Automatic transcription')).toBeVisible({timeout:150000});
  await finish();
  await expect(words,await page.locator('.tr-card').innerText()).toContainText('English');
  await words.locator('summary').click();
  await expect(words).toContainText(/quiet|moment|waves|listen/i);
  const times = await words.locator('button').allTextContents();
  expect(times.length).toBeGreaterThan(5);
  const at = times.findIndex(s=>Number(s.match(/([\d.]+)–/)?.[1])>.2);
  expect(at).toBeGreaterThan(0);
  await words.locator('button').nth(at).click();
  const seconds=Number(times[at].match(/([\d.]+)–/)?.[1]);
  await expect.poll(()=>page.locator('.tr-card video').evaluate(v=>v.currentTime)).toBeCloseTo(seconds,2);
  const sizes=await page.evaluate(async()=>{
    const cache=await caches.open('openheygen-models-v1');
    const urls=(await cache.keys()).filter(k=>k.url.includes('whisper-tiny/'));
    return Promise.all(urls.map(async k=>Number((await (await cache.match(k)).blob()).size)));
  });
  expect(sizes.reduce((n,v)=>n+v,0)).toBe(43613734);
  await page.route('https://**',r=>r.abort());
  await page.getByLabel('Source video language').selectOption('English');
  await page.getByLabel('Cue 1 text').fill('Checking the offline pass');
  await button(page,'Automatic transcription').click();
  await finish();
  await expect(page.getByLabel('Cue 1 text')).not.toHaveValue('Checking the offline pass');
  await expect(words.locator('button')).toHaveText(times);
  await expect(page.getByText(/could not get this tool/i)).toHaveCount(0);
});
