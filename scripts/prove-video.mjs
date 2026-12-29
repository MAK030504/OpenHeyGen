/**
 * Verify the saved native video offline. --inspect checks launcher readiness only.
 * --record and --record-photo each require an installed Wan model, an idle GPU
 * and a production build. Use --photo to check the saved photo run offline.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const model='wan-t2v', licence='Apache-2.0';
const names=['Wan 2.1 VACE 1.3B','Wan 2.1 VACE 1.3B · Compact'];
const run=process.argv[2];
const photo=run==='--record-photo'||run==='--photo';
const prompt=photo?'A jellyfish pulses its bell and glides upwards through drifting specks of light.':
  'A yellow paper boat bobs on a rippling blue pond in soft sunshine, tiny waves reflect the sky, close side view, gentle camera movement.';
const request={prompt,seed:42,ratio:'16:9',seconds:3};
const route=photo?'#/tool/image-to-video?motion=generated':'#/creative/video';
const folder=new URL('../docs/local-runs/',import.meta.url);
const file=ext=>new URL((photo?'wan-photo.':'wan.')+ext,folder);
const sha=data=>createHash('sha256').update(data).digest('hex');

async function throughStudio(record){
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
    const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
    const button=name=>page.getByRole('button',{name,exact:true});
    const errors=[];
    let sent=false,ownJob='',verified=false,cancelled=false,reference='';
    page.on('pageerror',e=>errors.push(e.message));
    await page.context().route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url());
      if(url.protocol==='http:' && url.hostname==='127.0.0.1'){
        if(['HEAD','GET','OPTIONS'].includes(req.method()))return r.continue();
        if(req.method()==='POST' && url.pathname==='/local-video'){
          const body=req.postDataJSON();
          if(body.model===model){
            if(body.action==='inspect')return r.continue();
            const expected=photo?Object.keys(body).length===8 && body.referenceMode==='first-frame' &&
              body.images?.length===1 && body.images[0]===reference && reference.startsWith('data:image/jpeg;base64,'):
              Object.keys(body).length===6;
            if(record && verified && !sent && body.action==='submit' && expected &&
              Object.entries(request).every(([k,v])=>body[k]===v)){
              sent=true;
              // Record the opaque ticket before the first poll can leave the browser.
              const reply=await r.fetch({maxRedirects:0,maxRetries:0,timeout:60000});
              const ticket=await reply.json();
              if(reply.ok() && typeof ticket.id==='string' && ticket.id.trim())ownJob=ticket.id;
              return r.fulfill({response:reply});
            }
            if(ownJob && ownJob===body.id && ['cancel','status'].includes(body.action)){
              if(body.action==='cancel')cancelled=true;
              return r.continue();
            }
          }
        }
      }
      errors.push('Disallowed request to '+url.pathname);
      return r.abort();
    });
    const action=(response,name)=>response.url().endsWith('/local-video') &&
      response.request().method()==='POST' && response.request().postDataJSON().action===name;
    const inspect=page.waitForResponse(r=>action(r,'inspect'));
    await page.goto(app.url+route);
    const status=await (await inspect).json();
    assert.equal(status.model,model);
    assert.equal(status.license,licence);
    assert.ok(names.includes(status.name));
    if(!record){
      assert.equal(sent,false);
      assert.deepEqual(errors,[]);
      console.log('Local video readiness',{name:status.name,ready:status.ready,installed:status.installed});
      return;
    }
    assert.ok(status.ready && status.installed,'The verified local video model must be installed before recording.');
    verified=true;
    if(photo){
      assert.ok(status.supportsFirstFrame || status.referenceMode==='first-frame','This setup does not pin a first frame.');
      await button('Use example photo').click();
      await page.getByLabel(/permission to animate/).check();
      reference=await page.getByRole('img',{name:'Video reference',exact:true}).getAttribute('src');
      assert.equal(await page.getByLabel('Describe your shot').inputValue(),prompt);
    }
    await page.getByLabel('Describe your shot').fill(prompt);
    await page.getByLabel('Variation').fill(String(request.seed));
    await button('3s').click();
    await button(request.ratio).click();
    const start=Date.now();
    const completed=page.waitForResponse(async r=>{
      if(!action(r,'status'))return false;
      return !r.ok() || (await r.json()).state!=='pending';
    },{timeout:45*60_000});
    const [reply]=await Promise.all([
      Promise.race([
        completed,
        page.locator('.cr-local-video [role=alert]').waitFor({timeout:45*60_000}).then(()=>{throw Error('The local video card reported a failure.');}),
      ]),
      button('Generate').click(),
    ]);
    assert.ok(sent && ownJob && !cancelled && reply.ok());
    const result=await reply.json();
    assert.equal(result.state,'completed');
    assert.match(result.video,/^data:video\/mp4;base64,/);
    const raw=Buffer.from(result.video.split(',')[1],'base64');
    const movie=page.locator('.cr-shot-result video');
    await movie.waitFor();
    const details=await movie.evaluate(async (el,reference)=>{
      el.muted=true;
      if(el.readyState<2)await new Promise((resolve,reject)=>{el.onloadeddata=resolve;el.onerror=reject;});
      const width=el.videoWidth,height=el.videoHeight,duration=el.duration;
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      let firstFrame;
      if(reference){
        const still=new Image();
        still.src=reference;
        await still.decode();
        ctx.drawImage(still,0,0,width,height);
        const source=ctx.getImageData(0,0,width,height).data;
        ctx.drawImage(el,0,0);
        const start=ctx.getImageData(0,0,width,height).data;
        // Compare spatial detail to the reference and its reflection. A flat
        // frame or unrelated shot should not pass on color similarity alone.
        let aligned=0,reflected=0;
        for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let c=0;c<3;c++){
          const i=4*(y*width+x)+c;
          aligned+=Math.abs(start[i]-source[i]);
          reflected+=Math.abs(start[i]-source[4*(y*width+width-1-x)+c]);
        }
        firstFrame={aligned,reflected};
      }
      let last=null,pixels=0,delta=0;
      for(const t of [.25,1.5,2.65]){
        await new Promise(resolve=>{el.onseeked=resolve;el.currentTime=t;});
        ctx.drawImage(el,0,0);
        const next=ctx.getImageData(0,0,width,height).data;
        if(last)for(let i=0;i<next.length;i+=4){
          delta+=Math.abs(next[i]-last[i])+Math.abs(next[i+1]-last[i+1])+Math.abs(next[i+2]-last[i+2]);
          pixels++;
        }
        last=next;
      }
      return {width,height,duration,meanChange:delta/(pixels*3),firstFrame};
    },reference);
    if(photo)assert.ok(details.firstFrame.aligned<details.firstFrame.reflected,'Opening frame did not retain the picture layout.');
    const seconds=(Date.now()-start)/1000;
    assert.ok(details.meanChange>1,'The clip did not show enough change across three frames.');
    assert.equal(details.width,512);
    assert.equal(details.height,288);
    assert.ok(Math.abs(details.duration-request.seconds)<.6);
    const [download]=await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link',{name:'Download video'}).click(),
    ]);
    const saved=await readFile(await download.path());
    assert.equal(sha(saved),sha(raw));
    assert.ok(saved.length>1e5);
    await movie.scrollIntoViewIfNeeded();
    const preview=await page.screenshot({type:'jpeg',quality:88});
    await button('Edit as B-roll in Studio').click();
    await page.waitForURL(/#\/studio\/[^/]+$/);
    await page.reload();
    await page.locator('.ed-stage canvas').waitFor();
    const stored=await page.evaluate(async()=>{
      const asset=await new Promise((resolve,reject)=>{
        const open=indexedDB.open('ov-studio');
        open.onerror=()=>reject(open.error);
        open.onsuccess=()=>{
          const db=open.result,tx=db.transaction(['projects','assets']);
          tx.onerror=()=>reject(tx.error);
          tx.oncomplete=()=>db.close();
          const req=tx.objectStore('projects').get(location.hash.split('/').pop());
          req.onsuccess=()=>{
            const layer=req.result?.scenes[0]?.elements.find(x=>x.clipAssetId);
            if(!layer?.video) return reject(Error('Missing editable layer'));
            if(req.result.scenes[0].silentDurationSec!==layer.video.durationSec)
              return reject(Error('The scene length no longer matches its clip.'));
            const get=tx.objectStore('assets').get(layer.clipAssetId);
            get.onsuccess=()=>resolve(get.result.blob);
          };
        };
      });
      const digest=await crypto.subtle.digest('SHA-256',await asset.arrayBuffer());
      return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    });
    assert.equal(stored,sha(saved));
    assert.deepEqual(errors,[]);
    const report={model:status.name,licence,route,request,...details,seconds,sha256:sha(saved),stored,
      started:new Date(start).toISOString(),platform:process.platform,arch:process.arch,browser:browser.version()};
    await mkdir(folder,{recursive:true});
    await writeFile(file('mp4'),saved);
    await writeFile(file('jpg'),preview);
    await writeFile(file('json'),JSON.stringify(report,null,2)+'\n');
  }finally{
    await browser?.close();
    app.stop();
  }
}

if(run==='--inspect')await throughStudio(false);
else{
  if(run==='--record'||run==='--record-photo')await throughStudio(true);
  const report=JSON.parse(await readFile(file('json'),'utf8'));
  const video=await readFile(file('mp4'));
  assert.ok(names.includes(report.model));
  assert.equal(report.licence,licence);
  assert.equal(report.route,route);
  assert.deepEqual(report.request,request);
  if(photo)assert.ok(report.firstFrame.aligned<report.firstFrame.reflected);
  assert.ok(report.seconds>0 && report.meanChange>1);
  assert.ok(report.width===512 && report.height===288 && Math.abs(report.duration-request.seconds)<.6);
  assert.ok(video.length>1e5 && video.toString('ascii',4,8)==='ftyp');
  assert.equal(sha(video),report.sha256);
  assert.equal(report.stored,report.sha256);
  assert.ok((await readFile(file('jpg'))).length>1000);
  console.log('Native video verified',report);
}
