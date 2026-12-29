/** End-of-run check for an installed local writer and image engine. No remote requests. */
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { assets } from '../apps/web/src/lib/writer/model.js';
import { launch } from '../runtime/launch.mjs';

process.env.STUDIO_NO_OPEN='1';
const app=await launch({localPort:0});
let browser;
try {
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:860}});
  const files=new Set(),errors=[];
  let generated=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const request=route.request(), url=new URL(request.url());
    if (url.protocol==='http:' && url.hostname==='127.0.0.1') {
      if (['GET','HEAD','OPTIONS'].includes(request.method())) {
        if (request.method()==='GET' && url.pathname.startsWith('/__models/smollm2/')) files.add(url.pathname);
        return route.continue();
      }
      if (request.method()==='POST' && url.pathname==='/generate' && !generated) {
        const body=request.postDataJSON();
        if (body.provider==='comfyui' && body.model==='Z-Image Turbo' && body.prompt.startsWith('Background illustration')) {
          generated=true;
          return route.continue();
        }
      }
    }
    errors.push('Blocked request to '+url.pathname);
    return route.abort();
  });
  await page.addInitScript(()=>localStorage.setItem('ov.settings',JSON.stringify({sources:{script:'browser-writer'}})));
  const ready=page.waitForResponse(r=>r.url().endsWith('/status') && r.request().method()==='GET' && r.ok());
  await page.goto(app.url+'#/agent');
  const {recommendation,comfy}=await (await ready).json();
  assert.ok(comfy && recommendation?.installed && recommendation?.name==='Z-Image Turbo');
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const prompt='Write two short lines about an orange teapot on a blue table.';
  await page.getByLabel('Your idea or script').fill(prompt);
  await button('Draft scenes').click();
  const field=page.getByLabel('Script of scene 1',{exact:true});
  await field.waitFor({timeout:180_000});
  const original=await field.inputValue();
  assert.ok(original.trim() && original!==prompt);
  assert.ok(Object.keys(assets).every(name=>files.has('/__models/smollm2/'+name)));
  page.once('dialog',async d=>{
    assert.match(d.message(),/Free/);
    await d.accept();
  });
  await button('Illustrate scene').first().click();
  const image=page.getByAltText('Generated background').first();
  await image.waitFor({timeout:1_200_000});
  assert.ok(generated && await image.evaluate(async el=>{await el.decode();return el.naturalWidth>=512;}));
  await button('Saved drafts').click();
  await button(/^Open draft Pictures/).first().click();
  await image.waitFor();
  await field.fill('A new narration.');
  await button('Undo scene change').click();
  assert.equal(await field.inputValue(),original);
  await button('Redo scene change').click();
  assert.equal(await field.inputValue(),'A new narration.');
  await button('Open in the studio').click();
  await page.waitForURL(/#\/studio\//);
  await page.reload();
  assert.equal(await page.locator('textarea.ed-text').first().inputValue(),'A new narration.');
  assert.deepEqual(errors,[]);
} finally { await browser?.close(); app.stop(); }
