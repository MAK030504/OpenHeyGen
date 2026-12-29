/** End-of-run, with the installed browser writer and two local voices. */
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { launch } from '../runtime/launch.mjs';
import { button } from './browser/fixtures.mjs';

process.env.STUDIO_NO_OPEN='1';
const app=await launch({localPort:0});
let browser;
try {
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
  const page=await browser.newPage({serviceWorkers:'block'});
  const files=new Set(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    if (url.protocol==='http:' && url.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(req.method())) {
      if(req.method()==='GET') files.add(url.pathname);
      return route.continue();
    }
    errors.push('Unexpected request to '+url.hostname);
    return route.abort();
  });
  await page.addInitScript(()=>{
    localStorage.setItem('ov.settings',JSON.stringify({sources:{script:'browser-writer',voice:'browser-voice'}}));
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){window.sound=this;return play.call(this);};
  });
  await page.goto(app.url+'#/podcast');
  const prompt='Interview an illustrator about sketching trees.';
  await page.getByLabel('Podcast Content',{exact:true}).fill(prompt);
  await button(page,'Write script').click();
  const field=page.getByLabel('Your Script',{exact:true});
  await field.waitFor({timeout:180000});
  const draft=await field.inputValue();
  assert.ok(draft.includes('Host:') && draft.trim()!=='Host: '+prompt);
  assert.ok([...files].some(p=>p.startsWith('/__models/smollm2/')));
  for(const [role,portrait,voice] of [['Host','Sage','Heart'],['Guest','Fern','Bella']]){
    await button(page,'Change '+role).click();
    await button(page,'Public Avatars').click();
    await button(page,portrait).click();
    await button(page,'Pick a voice for '+role).click();
    await page.locator('.vo-text').filter({hasText:voice}).first().click();
    await button(page,'Next').click();
    await page.evaluate(()=>{window.sound=null;});
    await button(page,'Play '+role+' sample').click();
    await page.waitForFunction(()=>window.sound?.currentTime>.1,null,{timeout:180000});
    assert.ok(await page.evaluate(()=>window.sound.duration>1));
    await page.waitForFunction(()=>window.sound?.ended);
  }
  for(const voice of ['af_heart','af_bella']) assert.ok(files.has('/__models/kokoro/voices/'+voice+'.bin'));
  await field.fill('Host: Can we start?\nGuest: Yes, welcome.');
  await button(page,'Swap speakers').click();
  assert.match(await page.getByRole('region',{name:'Host',exact:true}).innerText(),/Fern.*Bella/s);
  await button(page,'Video Layout: 16:9 Wide').click();
  await page.getByRole('option',{name:'9:16 Tall'}).click();
  const generate=async name=>{
    page.once('dialog',async d=>{
      assert.match(d.message(),/Generate only turn 1.*Free/);
      await d.accept();
    });
    await button(page,name).click();
    await button(page,'Regenerate turn 1').waitFor({timeout:180000});
    await button(page,'Cancel').waitFor({state:'hidden',timeout:180000});
    return page.locator('.pod-turns audio').getAttribute('src');
  };
  const first=await generate('Generate turn 1');
  assert.ok(first);
  assert.notEqual(await generate('Regenerate turn 1'),first);
  assert.equal(await page.locator('.pod-turns audio').count(),1);
  await page.reload();
  await button(page,'Saved episodes').click();
  await page.getByLabel('Open episode').selectOption({index:1});
  assert.equal(await field.inputValue(),'Host: Can we start?\nGuest: Yes, welcome.');
  await button(page,'Video Layout: 9:16 Tall').waitFor();
  await button(page,'Open in Studio').click();
  await page.waitForURL(/#\/studio\//);
  assert.equal(await page.locator('textarea.ed-text').first().inputValue(),'Can we start?');
  assert.deepEqual(errors,[]);
} finally { await browser?.close(); app.stop(); }
