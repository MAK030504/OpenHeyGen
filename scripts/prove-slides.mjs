/** --record uses the locally installed, verified SmolLM2 model through the slide writer. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { assets, modelId, revision } from '../apps/web/src/lib/writer/model.js';

const output = new URL('../docs/local-runs/slides.json',import.meta.url);
const prompt = 'How bees collect nectar from flowers and turn it into honey.';
const paths = Object.keys(assets).map(file=>'/__models/smollm2/'+file).sort();
function verify(result) {
  assert.equal(result.modelId,modelId);
  assert.equal(result.revision,revision);
  assert.equal(result.prompt,prompt);
  assert.deepEqual(result.files,paths);
  assert.ok(result.seconds > 0 && result.slides.length >= 2);
  assert.ok(result.slides.every(text=>text.trim() && text !== prompt));
  assert.match(result.slides.join(' '),/bees?|nectar|honey/i);
  assert.deepEqual(result.afterReload,result.slides);
}
if (process.argv.includes('--record')) {
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
    const page = await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const requests = new Set(), errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const req = route.request(), url = new URL(req.url());
      if (url.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(req.method())) {
        if (req.method()==='GET' && paths.includes(url.pathname)) requests.add(url.pathname);
        return route.continue();
      }
      errors.push('Unexpected request to '+url.hostname);
      return route.abort();
    });
    await page.addInitScript(()=>localStorage.setItem('ov.settings',JSON.stringify({sources:{script:'browser-writer'}})));
    await page.goto(app.url+'#/slides?write=1');
    const button = name=>page.getByRole('button',{name,exact:typeof name==='string'});
    await button('Script writer').click();
    await page.getByLabel('Topic or notes').fill(prompt);
    const start = Date.now();
    await button('Draft slides').click();
    const narration = page.getByLabel('Narration',{exact:true});
    await narration.or(page.getByRole('alert')).first().waitFor({timeout:180000});
    if (!await narration.isVisible()) throw Error(await page.locator('body').innerText());
    const seconds = (Date.now()-start)/1000;
    const slides = [];
    for (const option of await button(/^Review slide \d+$/).all()) {
      await option.click();
      slides.push(await narration.inputValue());
    }
    await button(/^Open \d+ slides? in Studio/).click();
    await page.waitForURL(/#\/studio\//);
    await page.locator('.ed-text').first().waitFor();
    await page.reload();
    await page.locator('.ed-text').first().waitFor();
    const afterReload = await page.locator('.ed-text').evaluateAll(fields=>fields.map(field=>field.value));
    assert.deepEqual(errors,[]);
    const result = {modelId,revision,prompt,seconds,files:[...requests].sort(),slides,afterReload};
    verify(result);
    await writeFile(output,JSON.stringify(result,null,2)+'\n');
  } finally { await browser?.close(); app.stop(); }
}
verify(JSON.parse(await readFile(output,'utf8')));
console.log('Verified local slide narration and Studio reload.');
