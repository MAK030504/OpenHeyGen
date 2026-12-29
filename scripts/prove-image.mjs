/**
 * Offline check by default. Use --record only when a local inference slot is free,
 * the verified model is installed and the production app is built.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const model = 'Z-Image Turbo';
const licence = 'Apache-2.0';
const prompt = 'Product photograph of a single orange ceramic teapot on a sky blue table, afternoon window light, soft shadow, minimalist studio';
const folder = new URL('../docs/local-runs/', import.meta.url);
const file = name => new URL(name, folder);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function record() {
  process.env.STUDIO_NO_OPEN = '1';
  const {launch} = await import('../runtime/launch.mjs');
  const app = await launch({localPort:0});
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
    const page = await browser.newPage({viewport:{width:1440,height:900}, serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    // Refuse uploads, installs, hosted endpoints and unintended second jobs even if a default changes.
    let submitted = false;
    await page.route('**/*', route=>{
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === 'http:' && url.hostname === '127.0.0.1') {
        if (request.method() === 'GET' || request.method() === 'OPTIONS') return route.continue();
        if (!submitted && url.pathname === '/generate' && request.method() === 'POST') {
          const body = request.postDataJSON();
          if (body.provider === 'comfyui' && body.model === model && body.prompt === prompt && !body.image) {
            submitted = true;
            return route.continue();
          }
        }
      }
      errors.push('Disallowed request to '+url.pathname);
      return route.abort();
    });
    const status = page.waitForResponse(r=>r.url().endsWith('/status') && r.request().method()==='GET' && r.ok());
    await page.goto(app.url+'#/settings?stage=image');
    const {recommendation,models,comfy,installing} = await (await status).json();
    assert.ok(comfy && !installing && models.includes(model), 'Start the local image service with the verified model installed first.');
    assert.equal(recommendation?.id,'z-image');
    assert.equal(recommendation?.license,licence);
    assert.ok(recommendation?.installed && recommendation?.name === model);
    await page.getByRole('button',{name:'Pick the best available model',exact:true}).click();
    await page.getByText(model+' selected for image creation.').waitFor();
    await page.getByRole('link',{name:'Create an image',exact:true}).click();
    await page.getByRole('link',{name:model,exact:true}).waitFor();
    await page.getByLabel('Describe your image').fill(prompt);
    const start = Date.now();
    const [response] = await Promise.all([
      page.waitForResponse(r=>r.url().endsWith('/generate') && r.request().method()==='POST',{timeout:20*60_000}),
      page.getByRole('button',{name:'Generate',exact:true}).click(),
    ]);
    assert.ok(submitted && response.ok(),'Image generation failed, HTTP '+response.status());
    const bytes = Buffer.from((await response.json()).image.replace(/^data:image\/png;base64,/,''),'base64');
    const preview = page.locator('.cr-image figure img');
    await preview.waitFor();
    const dimensions = await preview.evaluate(async image=>{
      await image.decode();
      return {width:image.naturalWidth,height:image.naturalHeight};
    });
    const seconds = (Date.now()-start)/1000;
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button',{name:'Download image',exact:true}).click(),
    ]);
    const saved = await readFile(await download.path());
    assert.equal(sha(saved),sha(bytes),'Downloaded file differs from the generated image.');
    assert.deepEqual(errors,[]);
    await mkdir(folder,{recursive:true});
    await writeFile(file('image.png'),saved);
    await preview.scrollIntoViewIfNeeded();
    await writeFile(file('image-screen.jpg'),await page.screenshot({type:'jpeg',quality:88}));
    const report = {
      model, licence, prompt, ...dimensions, seconds, sha256:sha(saved),
      started:new Date(start).toISOString(), route:'#/creative/image', provider:'comfyui',
      platform:process.platform, arch:process.arch, browser:browser.version(),
    };
    await writeFile(file('image.json'),JSON.stringify(report,null,2)+'\n');
  } finally {
    await browser?.close();
    app.stop();
  }
}

if (process.argv[2]==='--record') await record();
const report = JSON.parse(await readFile(file('image.json'),'utf8'));
const image = await readFile(file('image.png'));
assert.equal(report.model,model);
assert.equal(report.licence,licence);
assert.equal(report.prompt,prompt);
assert.equal(report.provider,'comfyui');
assert.equal(report.route,'#/creative/image');
assert.ok(report.seconds>0 && report.width>=256 && report.height>=256);
assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
assert.equal(image.readUInt32BE(16),report.width);
assert.equal(image.readUInt32BE(20),report.height);
assert.equal(sha(image),report.sha256);
assert.ok((await readFile(file('image-screen.jpg'))).length>1000);
console.log('Image verified',report);
