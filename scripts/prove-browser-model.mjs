/** Offline verification by default. --record runs the actual app with local model files only. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const variant=process.argv[2];
assert.ok(['pixel','workflow','postcard'].includes(variant),'Choose pixel, workflow or postcard.');
const voice=variant==='postcard', workflow=variant!=='pixel';
const model=voice?'Kokoro-82M':'Mini Pixel Art l-p1';
const licence=voice?'Apache-2.0':'MIT';
const prompt=voice?'Take a quiet moment. Listen to the waves, and breathe in the fresh sea air.':'green apple with a leaf';
const route=workflow?'#/workflows':'#/creative/image?mode=pixel';
const folder=new URL('../docs/local-runs/',import.meta.url);
const file=extension=>new URL(variant+'.'+extension,folder);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const sources=voice?['cmudict.dict','voices/af_heart.bin','onnx/model_q8f16.onnx'].map(path=>'/__models/kokoro/'+path)
  : ['vocab.json','palette.bin','model.onnx'].map(path=>'/__models/mini-pixel-art/'+path);
const button=(page,name)=>page.getByRole('button',{name,exact:true});

async function record(){
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
    const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
    const errors=[],loaded=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{if(msg.type()==='error') console.warn(msg.text().slice(0,220));});
    await page.context().route('**/*',request=>{
      const req=request.request(),url=new URL(req.url());
      if(url.protocol==='http:' && url.hostname==='127.0.0.1' && ['HEAD','GET','OPTIONS'].includes(req.method())){
        if(req.method()==='GET' && url.pathname.startsWith('/__models/')) loaded.push(url.pathname);
        return request.continue();
      }
      errors.push('Unexpected request to '+url.hostname);
      return request.abort();
    });
    await page.goto(app.url+route);
    const ready=await page.evaluate(files=>Promise.all(files.map(async path=>(await fetch(path,{method:'HEAD',cache:'no-store'})).ok)),sources);
    assert.ok(ready.every(Boolean),'Install the checksum-pinned model files in the shared folder first.');
    if(workflow){
      await page.getByRole('button',{name:voice?/Narrated postcard/:/Pixel sticker/}).click();
      assert.equal(await page.getByLabel(voice?'English script':'Pixel prompt').inputValue(),prompt);
    }else{
      await button(page,'Pixel art').click();
      await page.getByLabel('Describe your image').fill(prompt);
      assert.equal(await page.getByLabel('Variation').inputValue(),'42');
    }
    const start=Date.now();
    await button(page,workflow?'Run workflow':'Generate').click();
    const media=page.locator(workflow?'.wf-steps > li:last-child .wf-output '+(voice?'video':'img'):'.cr-image figure img');
    const fail=page.locator(workflow?'.wf [role=alert]':'.cr-image [role=alert]');
    await media.or(fail).first().waitFor({timeout:180000});
    if(await fail.count()) throw Error(await fail.first().innerText());
    const seconds=(Date.now()-start)/1000;
    const info=await media.evaluate(async media=>{
      if(media.tagName==='VIDEO'){
        await media.play();
        await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error('Cannot play saved output.')),10000);
          media.ontimeupdate=()=>{ if(media.currentTime>.25){clearTimeout(timeout);media.pause();resolve();} };
        });
        return {width:media.videoWidth,height:media.videoHeight,duration:media.duration};
      }
      await media.decode();
      const canvas=document.createElement('canvas');
      canvas.width=media.naturalWidth;
      canvas.height=media.naturalHeight;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(media,0,0);
      const colors=new Set(new Uint32Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer));
      return {width:canvas.width,height:canvas.height,colors:colors.size};
    });
    const steps=await page.locator('.wf-steps > li[data-state=done] h2').allTextContents();
    const downloadLink=workflow ? page.locator('.wf-steps > li:last-child a[download]') : button(page,'Download image');
    const [download]=await Promise.all([page.waitForEvent('download'),downloadLink.click()]);
    const bytes=await readFile(await download.path());
    const ext=download.suggestedFilename().split('.').at(-1);
    assert.ok(voice?['mp4','webm'].includes(ext):ext==='png');
    assert.deepEqual(errors,[]);
    assert.deepEqual([...loaded].sort(),[...sources].sort());
    await mkdir(folder,{recursive:true});
    await media.scrollIntoViewIfNeeded();
    await writeFile(file('jpg'),await page.screenshot({type:'jpeg',quality:88,fullPage:workflow}));
    if(workflow){
      await page.reload();
      await media.waitFor();
      assert.deepEqual(await page.locator('.wf-steps > li[data-state=done] h2').allTextContents(),steps);
      if(voice){
        await page.getByRole('link',{name:'Edit in Studio'}).click();
        await page.locator('.ed-text').first().waitFor();
      }
    }
    const report={model,licence,route,prompt,seconds,...info,steps,loaded,ext,sha256:sha(bytes),
      started:new Date(start).toISOString(),platform:process.platform,arch:process.arch,browser:browser.version()};
    await writeFile(file(ext),bytes);
    await writeFile(file('json'),JSON.stringify(report,null,2)+'\n');
  }finally{ await browser?.close();app.stop(); }
}

if(process.argv[3]==='--record') await record();
const report=JSON.parse(await readFile(file('json'),'utf8'));
for(const [key,value] of Object.entries({model,licence,route,prompt})) assert.equal(report[key],value);
assert.ok(report.seconds>0);
assert.deepEqual(report.loaded.sort(),[...sources].sort());
assert.ok(voice?['mp4','webm'].includes(report.ext):report.ext==='png');
const bytes=await readFile(file(report.ext));
assert.equal(sha(bytes),report.sha256);
assert.ok((await readFile(file('jpg'))).length>1000);
assert.deepEqual(report.steps,voice?['Title card','Make speech','Level speech','Presenter video']:workflow?['Pixel art','Color filter','Pixel enlargement']:[]);
if(voice){
  assert.ok(report.width>=640 && report.height>=360 && report.duration>1 && bytes.length>20000);
  assert.ok(report.ext==='mp4'?bytes.toString('ascii',4,8)==='ftyp':bytes.toString('hex',0,4)==='1a45dfa3');
}else{
  assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(report.width,workflow?512:16);
  assert.equal(report.height,report.width);
  assert.equal(bytes.readUInt32BE(16),report.width);
  assert.equal(bytes.readUInt32BE(20),report.height);
  assert.ok(report.colors>3);
}
console.log('Verified',report);
