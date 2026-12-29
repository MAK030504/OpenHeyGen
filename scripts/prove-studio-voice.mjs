/** Default is an offline evidence check. --record uses installed files and actual Chrome playback. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { button, createVideo } from './browser/fixtures.mjs';

const file=ext=>new URL('../docs/local-runs/studio-voice.'+ext,import.meta.url);
const text='A green apple grows on a branch. Our basket is almost full.';
const sources=['cmudict.dict','onnx/model_quantized.onnx','voices/af_heart.bin'].map(name=>'/__models/kokoro/'+name);
const model='Kokoro-82M';
async function record(){
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
    const page=await browser.newPage({viewport:{width:1440,height:860},serviceWorkers:'block'});
    const errors=[],loaded=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.context().route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.protocol==='http:' && url.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(req.method())){
        if(req.method()==='GET' && url.pathname.startsWith('/__models/')) loaded.push(url.pathname);
        return route.continue();
      }
      errors.push('Unexpected request to '+url.hostname);
      return route.abort();
    });
    await page.addInitScript(()=>{
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){ window.lastSound=this; return play.call(this); };
    });
    await page.goto(app.url+'#/');
    const ready=await page.evaluate(files=>Promise.all(files.map(async path=>(await fetch(path,{method:'HEAD'})).ok)),sources);
    assert.ok(ready.every(Boolean),'Use installed voice files for this check.');
    await createVideo(page,text+'\n\nWe pick it in autumn.');
    const row=page.getByRole('listitem',{name:'Scene 1',exact:true});
    await button(row,'Choose voice').click();
    await button(page,'Choose a voice').click();
    await page.locator('.ed-voice').filter({hasText:'Heart'}).click();
    await button(row,'Hear a sample of Heart').click();
    const started=Date.now();
    await button(page,'Play sample').click();
    const stop=button(row,'Stop the sample');
    await stop.or(page.getByRole('alert')).first().waitFor({timeout:180000});
    if(!await stop.isVisible()) throw Error(await page.getByRole('alert').first().innerText());
    await page.waitForFunction(()=>window.lastSound?.currentTime>.1);
    const seconds=(Date.now()-started)/1000;
    const length=await page.evaluate(()=>window.lastSound.duration);
    await page.screenshot({path:file('jpg').pathname,type:'jpeg',quality:86});
    await row.getByRole('textbox').fill(text+' It is ready.');
    await button(row,'Hear a sample of Heart').waitFor();
    const stopped=await page.evaluate(()=>window.lastSound.paused && !window.lastSound.ended);
    assert.equal(stopped,true,'Editing must stop the old preview before the end');
    assert.deepEqual(loaded.sort(),sources);
    assert.deepEqual(errors,[]);
    await writeFile(file('json'),JSON.stringify({
      text,model,licence:'Apache-2.0',voice:'af_heart',seconds,length,stopped,loaded,
      started:new Date(started).toISOString(),browser:browser.version(),route:'#/studio/:id',
    },null,2)+'\n');
  } finally { await browser?.close(); app.stop(); }
}
if(process.argv.includes('--record')) await record();
const proof=JSON.parse(await readFile(file('json'),'utf8'));
assert.equal(proof.model,model);
assert.equal(proof.licence,'Apache-2.0');
assert.equal(proof.voice,'af_heart');
assert.equal(proof.text,text);
assert.equal(proof.stopped,true);
assert.deepEqual(proof.loaded,sources);
assert.ok(proof.seconds>0 && proof.length>1 && proof.length<15);
assert.ok((await readFile(file('jpg'))).length>1000);
console.log('Studio preview played and stopped after editing the line.',proof);
