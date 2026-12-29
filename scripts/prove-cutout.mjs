/** Offline proof check by default. --record requires the local application and installed U²-Net. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {createVideo,button,expect} from './browser/fixtures.mjs';

const folder=new URL('../docs/local-runs/',import.meta.url);
const file=name=>new URL(name,folder);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const source='/__models/u2net/u2netp.onnx';
const capacity=()=>{
  if(process.platform==='darwin'&&execFileSync('sysctl',['-n','kern.memorystatus_vm_pressure_level'],{encoding:'utf8'}).trim()!=='1')
    throw Error('Memory pressure is elevated. Try again when it returns to normal.');
};
async function saved(page){
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('ov-studio');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction(['projects','assets']);
      tx.oncomplete=()=>db.close();
      const req=tx.objectStore('projects').get(location.hash.split('/').at(-1));
      req.onsuccess=()=>{
        const id=req.result.scenes[0].elements[0].assetId;
        const file=tx.objectStore('assets').get(id);
        file.onsuccess=async()=>{
          const bytes=await file.result.blob.arrayBuffer();
          resolve({id,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')});
        };
      };
    };
  }));
}
async function download(page,name){
  const event=page.waitForEvent('download');
  await button(page,name).click();
  return readFile(await (await event).path());
}
async function record(){
  capacity();
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
    const page=await browser.newPage({viewport:{width:1440,height:860},serviceWorkers:'block'});
    page.setDefaultTimeout(9500);
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.context().route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&['GET','HEAD','OPTIONS'].includes(request.method())){
        if(url.pathname.startsWith('/__models/')&&request.method()==='GET')requests.push(url.pathname);
        return route.continue();
      }
      errors.push('Unexpected request to '+url.hostname);
      return route.abort();
    });
    await page.goto(app.url+'#/');
    assert.ok(await page.evaluate(async path=>(await fetch(path,{method:'HEAD'})).ok,source),'Start the launcher with the shared model directory.');
    await createVideo(page,'This apple is ready for the fruit basket.');
    await button(page,'Media').click();
    await page.getByLabel('Upload pictures').setInputFiles({name:'Orchard.png',mimeType:'image/png',buffer:await readFile(file('workflow.png'))});
    await button(page,'Add to scene').click();
    const original=await saved(page);
    await button(page,'AI Tools').click();
    await page.locator('button.ed-toolcard').filter({hasText:'Remove background'}).click();
    await expect(button(page,'Remove background here')).toBeEnabled();
    capacity();
    const start=Date.now();
    await button(page,'Remove background here').click();
    await expect(button(page,'Apply cutout')).toBeEnabled({timeout:35000});
    const seconds=(Date.now()-start)/1000;
    await page.getByAltText('Transparent cutout').waitFor();
    const image=await download(page,'Save PNG');
    const mask=await download(page,'Save mask');
    const stats=await page.evaluate(async({image,mask})=>{
      async function decode(raw){
        const picture=await createImageBitmap(new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:'image/png'}));
        const canvas=document.createElement('canvas');
        canvas.width=picture.width;canvas.height=picture.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(picture,0,0);picture.close();
        return ctx.getImageData(0,0,canvas.width,canvas.height);
      }
      const rgba=await decode(image),alpha=await decode(mask);
      let transparent=0,solid=0,partial=0,gray=true,difference=0;
      for(let i=0;i<rgba.data.length;i+=4){
        const a=rgba.data[i+3],v=alpha.data[i];
        if(v!==alpha.data[i+1]||v!==alpha.data[i+2]||alpha.data[i+3]!==255)gray=false;
        if(a<12)transparent++;else if(a>243)solid++;else partial++;
        difference+=Math.abs(v-a);
      }
      return {width:rgba.width,height:rgba.height,transparent,solid,partial,gray,difference:difference/(rgba.width*rgba.height)};
    },{image:image.toString('base64'),mask:mask.toString('base64')});
    console.log('Measured cutout',stats);
    const shot=async width=>{
      await page.setViewportSize({width,height:860});
      if(width===390&&await button(page,'Tools').count())await button(page,'Tools').click();
      await page.getByRole('checkbox',{name:'Show mask'}).scrollIntoViewIfNeeded();
      await page.screenshot({path:'docs/screens/studio-cutout-'+width+'.jpg',quality:89,animations:'disabled'});
    };
    await shot(1440);
    const toggle=page.getByRole('checkbox',{name:'Show mask'});
    await toggle.check();
    await page.getByAltText('Mask preview').waitFor();
    await page.waitForTimeout(200);
    await shot(390);
    await page.setViewportSize({width:1440,height:860});
    const edge=page.getByRole('slider',{name:'Refine edge'});
    await edge.focus();
    await edge.press('End');
    const changed=await download(page,'Save PNG');
    assert.notEqual(sha(changed),sha(image));
    await edge.press('Home');
    await edge.press('End');
    await button(page,'Apply cutout').click();
    await expect(button(page,'Remove background here')).toBeEnabled();
    const after=await saved(page);
    assert.notEqual(after.id,original.id);
    assert.equal(after.sha256,sha(changed));
    await button(page,'Undo').click();
    assert.deepEqual(await saved(page),original);
    await button(page,'Redo').click();
    assert.deepEqual(await saved(page),after);
    await page.reload();
    await expect(page.locator('.ed-text').first()).toBeAttached();
    assert.deepEqual(await saved(page),after);
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[source]);
    const report={model:'U²-Net small',licence:'Apache-2.0',seconds,source,...stats,sha256:sha(image),maskSha256:sha(mask),refinedSha256:sha(changed)};
    for(const [name,value]of [['cutout.png',image],['cutout-mask.png',mask],['cutout.json',JSON.stringify(report,null,2)+'\n']])await writeFile(file(name),value);
  }finally{
    await browser?.close();
    app.stop();
  }
}
if(process.argv.includes('--record'))await record();
const report=JSON.parse(await readFile(file('cutout.json'),'utf8'));
assert.equal(report.source,source);
assert.equal(report.licence,'Apache-2.0');
assert.equal(report.model,'U²-Net small');
assert.ok(report.seconds>0 && report.gray && report.width===512 && report.height===512);
assert.ok(report.partial>200 && report.solid>500 && report.transparent>500);
assert.equal(report.transparent+report.solid+report.partial,report.width*report.height);
assert.equal(report.sha256,sha(await readFile(file('cutout.png'))));
assert.equal(report.maskSha256,sha(await readFile(file('cutout-mask.png'))));
assert.notEqual(report.sha256,report.refinedSha256);
console.log('Studio cutout verified',report);
