/** Existing proof by default. --record runs the already installed model on the assistant screen. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {assets,modelId,revision} from '../apps/web/src/lib/writer/model.js';

const folder=new URL('../docs/local-runs/',import.meta.url);
const evidence=new URL('writer.json',folder);
const screenshot=new URL('writer-screen.jpg',folder);
const paths=Object.keys(assets).map(n=>'/__models/smollm2/'+n);
const prompt='Write three short sentences about picking ripe apples in an orchard on a sunny day.';
const licence='Apache-2.0';
async function record(){
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
    const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const errors=[],files=new Set();
    page.on('pageerror',error=>errors.push(error.message));
    await page.context().route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.protocol==='http:' && url.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(req.method())){
        if(req.method()==='GET' && paths.includes(url.pathname)) files.add(url.pathname);
        return route.continue();
      }
      errors.push('Unexpected request to '+url.hostname);
      return route.abort();
    });
    await page.goto(app.url+'#/home');
    await page.getByRole('region',{name:'Recent creations'}).waitFor();
    const available=await page.evaluate(async paths=>Promise.all(paths.map(async path=>
      Number((await fetch(path,{method:'HEAD'})).headers.get('content-length'))
    )),paths);
    assert.deepEqual(available,Object.values(assets).map(([bytes])=>bytes),'Open the launcher with the verified model installed.');
    await page.getByRole('button',{name:'Ask Vee'}).click();
    const panel=page.getByRole('dialog',{name:'Vee',exact:true});
    await panel.getByRole('textbox',{name:'Ask Vee'}).fill(prompt);
    await panel.getByRole('button',{name:'Send',exact:true}).click();
    const start=Date.now();
    await panel.getByRole('button',{name:'Draft locally · 367 MB'}).click();
    const draft=panel.getByLabel('Draft script');
    await draft.or(panel.getByRole('alert')).waitFor({timeout:180000});
    if(!await draft.isVisible())throw Error(await panel.getByRole('alert').innerText());
    const seconds=(Date.now()-start)/1000;
    const text=await draft.inputValue();
    assert.ok(text!==prompt && /apple|orchard/i.test(text));
    assert.deepEqual([...files].sort(),[...paths].sort());
    await draft.scrollIntoViewIfNeeded();
    const screen=await page.screenshot({type:'jpeg',quality:90});
    await panel.getByRole('button',{name:'Use as script'}).click();
    await page.waitForURL(/#\/studio\//);
    const first=page.locator('textarea.ed-text').first();
    await first.waitFor();
    assert.equal(await first.inputValue(),text.split(/\n\n+/)[0]);
    await page.reload();
    await first.waitFor();
    assert.equal(await first.inputValue(),text.split(/\n\n+/)[0]);
    assert.deepEqual(errors,[]);
    const report={route:'#/home',modelId,revision,licence,prompt,text,seconds,files:[...files],
      platform:process.platform,arch:process.arch,browser:browser.version(),started:new Date(start).toISOString()};
    await mkdir(folder,{recursive:true});
    await writeFile(screenshot,screen);
    await writeFile(evidence,JSON.stringify(report,null,2)+'\n');
  } finally {await browser?.close();app.stop();}
}
if(process.argv[2]==='--record') await record();
const report=JSON.parse(await readFile(evidence,'utf8'));
assert.equal(report.modelId,modelId);
assert.equal(report.revision,revision);
assert.equal(report.licence,licence);
assert.equal(report.prompt,prompt);
assert.ok(report.seconds>0 && report.text!==prompt && /apple|orchard/i.test(report.text));
assert.deepEqual(report.files.sort(),paths.sort());
assert.ok((await readFile(screenshot)).length>4096);
console.log('Verified local English draft with Studio handoff.',report.seconds,'seconds');
