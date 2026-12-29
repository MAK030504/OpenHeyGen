/** Validate a real image-conditioned edit. Recording uses the launcher, never the network. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const path=name=>new URL('../docs/local-runs/'+name,import.meta.url);
const input=await readFile(path('pixel.png'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const model='Mini Pixel Art l-p1',licence='MIT';
const prompt='red apple';
const label='Edit a reference';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});

async function check(source,edited){
  const page=await browser.newPage();
  try{
    const diff=await page.evaluate(async images=>{
      const [a,b]=await Promise.all(images.map(async encoded=>{
        const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
        const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
        if(image.width!==16 || image.height!==16) throw Error('Wrong size');
        const canvas=new OffscreenCanvas(16,16);
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0);
        return new Uint32Array(ctx.getImageData(0,0,16,16).data.buffer);
      }));
      let inside=0,outside=0,red=0;
      for(let y=0;y<16;++y) for(let x=0;x<16;++x){
        const i=y*16+x;
        if(a[i]!==b[i]){
          if((b[i]&255)>((b[i]>>>8)&255)+25) ++red;
          if(x>=4&&x<12&&y>=4&&y<12) ++inside;
          else ++outside;
        }
      }
      return {inside,outside,red};
    },[source.toString('base64'),edited.toString('base64')]);
    assert.ok(diff.red>20,'The selected region did not turn red');
    assert.ok(diff.inside>=10,'Edit did not change the reference');
    assert.equal(diff.outside,0,'Pixels outside the selected region changed');
    return diff;
  }finally{ await page.close(); }
}
async function record(){
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  const page=await browser.newPage({viewport:{width:1440,height:1024},serviceWorkers:'block'});
  const errors=[],loaded=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.protocol==='http:' && url.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(req.method())){
      if(req.method()==='GET' && url.pathname.startsWith('/__models/')) loaded.push(url.pathname);
      return route.continue();
    }
    errors.push('Blocked '+url.hostname);
    return route.abort();
  });
  try{
    await page.goto(app.url+'#/creative/image?mode=pixel');
    await button(page,label).click();
    const modal=page.getByRole('dialog');
    await modal.getByLabel('Reference image').setInputFiles(fileURLToPath(path('pixel.png')));
    await modal.getByAltText('Reference picture').waitFor();
    await modal.getByLabel('Edit only a region').check();
    await modal.getByLabel('Describe the edited picture').fill(prompt);
    await modal.getByLabel('Change strength').press('End');
    await modal.getByLabel('Change strength').press('ArrowLeft');
    const strength=Number(await modal.getByLabel('Change strength').inputValue());
    const started=Date.now();
    await button(modal,'Apply edit').click();
    const result=modal.getByAltText('Edited picture');
    await result.or(modal.getByRole('alert')).first().waitFor({timeout:90000});
    if(!await result.isVisible()) throw Error(await modal.getByRole('alert').innerText());
    const seconds=(Date.now()-started)/1000;
    await button(modal,'Before').click();
    await button(modal,'After').click();
    await modal.getByLabel('Compare original and edit').press('Home');
    for(let i=0;i<5;i++) await modal.getByLabel('Compare original and edit').press('PageUp');
    await result.scrollIntoViewIfNeeded();
    const screen=await page.screenshot({type:'jpeg',quality:90});
    await button(modal,'Save a new picture').click();
    const [download]=await Promise.all([page.waitForEvent('download'),button(page,'Download image').click()]);
    const bytes=await readFile(await download.path());
    const changes=await check(input,bytes);
    assert.deepEqual(errors,[]);
    assert.equal(loaded.length,3);
    assert.ok(loaded.includes('/__models/mini-pixel-art/model.onnx'));
    await writeFile(path('edit.png'),bytes);
    await writeFile(path('edit.jpg'),screen);
    const report={model,licence,prompt,seconds,strength,changes,sha256:sha(bytes),reference:sha(input),loaded,started:new Date(started).toISOString(),browser:browser.version(),platform:process.platform,arch:process.arch};
    await writeFile(path('edit.json'),JSON.stringify(report,null,2)+'\n');
  }finally{ await page.close();app.stop(); }
}
try{
  if(process.argv[2]==='--record') await record();
  const report=JSON.parse(await readFile(path('edit.json'),'utf8'));
  const output=await readFile(path('edit.png'));
  assert.equal(report.model,model);
  assert.equal(report.licence,licence);
  assert.equal(report.prompt,prompt);
  assert.equal(report.strength,.95);
  assert.equal(report.reference,sha(input));
  assert.equal(report.sha256,sha(output));
  assert.ok(report.seconds>0);
  assert.deepEqual(await check(input,output),report.changes);
  assert.ok((await readFile(path('edit.jpg'))).length>1000);
  console.log('Image edit verified',report);
} finally{ await browser.close(); }
