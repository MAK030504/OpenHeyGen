/** Live, read-only check of an installed studio. Blocks any attempt to submit, install or contact another host. */
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {launch} from '../runtime/launch.mjs';

process.env.STUDIO_NO_OPEN='1';
const app=await launch({localPort:0});
let browser;
try {
  browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
  const page=await browser.newPage({viewport:{width:1440,height:860},serviceWorkers:'block'});
  const issues=[];
  page.on('pageerror',error=>issues.push(error.message));
  await page.context().route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.protocol==='http:' && url.hostname==='127.0.0.1'){
      if(['GET','OPTIONS'].includes(req.method())) return route.continue();
      if(req.method()==='POST' && url.pathname==='/local-video' && req.postDataJSON().action==='inspect') return route.continue();
    }
    issues.push('Blocked '+req.method()+' '+url.pathname);
    return route.abort();
  });
  const reply=page.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith('/local-video'));
  await page.goto(app.url+'#/creative/video');
  const result=await (await reply).json();
  console.log(result);
  assert.equal(result.model,'wan-t2v');
  assert.equal(result.license,'Apache-2.0');
  await page.locator('.cr-local-video').getByText(result.name,{exact:false}).waitFor();
  if(result.canInstall && !result.installed) await page.getByRole('button',{name:/Download video model/}).waitFor();
  if(!result.ready) assert.ok(await page.getByRole('button',{name:'Generate',exact:true}).isDisabled());
  assert.deepEqual(issues,[]);
  if(process.argv.includes('--screen')) await page.screenshot({path:'docs/screens/video-setup.jpg',type:'jpeg',quality:88});
} finally { await browser?.close(); app.stop(); }
