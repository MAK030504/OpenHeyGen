/** Reads existing evidence by default. --record is an explicit browser inference using installed models only. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const model = 'Kokoro-82M';
const licence = 'Apache-2.0';
const text = 'This is our English voice. You can turn these words into a short video.';
const folder = new URL('../docs/local-runs/', import.meta.url);
const file = name => new URL(name, folder);
const sources=['cmudict.dict','voices/af_heart.bin','onnx/model_quantized.onnx'].map(path=>'/__models/kokoro/'+path);
const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
function audioInfo(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,16),'WAVEfmt ');
  assert.equal(bytes.readUInt32LE(4),bytes.length-8);
  assert.equal(bytes.readUInt16LE(20),1);
  assert.equal(bytes.readUInt16LE(22),1);
  assert.equal(bytes.readUInt16LE(34),16);
  assert.equal(bytes.readUInt32LE(40),bytes.length-44);
  const rate=bytes.readUInt32LE(24);
  const duration=(bytes.length-44)/2/rate;
  assert.ok(rate>=24000 && duration>1 && duration<30);
  let peak=0;
  for(let n=44;n<bytes.length;n+=2) peak=Math.max(peak,Math.abs(bytes.readInt16LE(n)));
  assert.ok(peak>500,'No audible signal');
  return {rate,duration,peak};
}
async function record(){
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../runtime/launch.mjs');
  const app=await launch({localPort:0});
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'});
    const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const errors=[],loaded=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',m=>{if (m.type()==='error') console.warn(m.text().slice(0,200));});
    await page.context().route('**/*',route=>{
      const request=route.request();
      const url=new URL(request.url());
      if (url.protocol==='http:' && url.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(request.method())) {
        if(request.method()==='GET' && sources.includes(url.pathname)) loaded.push(url.pathname);
        return route.continue();
      }
      errors.push('Unexpected request to '+url.hostname);
      return route.abort();
    });
    await page.goto(app.url+'#/creative/voice');
    await page.getByRole('link',{name:'Kokoro English',exact:true}).waitFor();
    await page.getByRole('button',{name:'Heart',exact:true}).waitFor();
    const ready=await page.evaluate(async files=>Promise.all(files.map(async path=>(await fetch(path,{method:'HEAD',cache:'no-store'})).ok)),sources);
    assert.ok(ready.every(Boolean),'Install verified local voice assets before recording.');
    await page.getByRole('textbox',{name:'Script',exact:true}).fill(text);
    const start=Date.now();
    await page.getByRole('button',{name:'Generate',exact:true}).click();
    const link=page.getByRole('link',{name:'Download WAV',exact:true});
    await link.or(page.locator('.cr-voice [role=alert]')).first().waitFor({timeout:5*60_000});
    if(!await link.isVisible()) throw Error(await page.locator('.cr-voice [role=alert]').innerText());
    const seconds=(Date.now()-start)/1000;
    assert.deepEqual(loaded.sort(),[...sources].sort());
    assert.deepEqual(errors,[]);
    await page.locator('.cr-voice audio').evaluate(async audio=>{
      await audio.play();
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Playback did not advance')),5000);
        audio.ontimeupdate=()=>{if(audio.currentTime>.1){clearTimeout(timeout);audio.pause();resolve();}};
      });
    });
    const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
    const bytes=await readFile(await download.path());
    const info=audioInfo(bytes);
    await mkdir(folder,{recursive:true});
    await writeFile(file('speech.wav'),bytes);
    await writeFile(file('speech-screen.jpg'),await page.screenshot({type:'jpeg',quality:88}));
    const report={
      model,licence,text,voice:'af_heart',seconds,...info,sha256:sha(bytes),started:new Date(start).toISOString(),
      route:'#/creative/voice',platform:process.platform,arch:process.arch,browser:browser.version(),loaded,
    };
    await writeFile(file('speech.json'),JSON.stringify(report,null,2)+'\n');
  } finally {
    await browser?.close();
    app.stop();
  }
}
if (process.argv[2]==='--record') await record();
const report=JSON.parse(await readFile(file('speech.json'),'utf8'));
const wav=await readFile(file('speech.wav'));
assert.equal(report.model,model);
assert.equal(report.licence,licence);
assert.equal(report.text,text);
assert.equal(report.voice,'af_heart');
assert.equal(report.route,'#/creative/voice');
assert.ok(report.seconds>0);
assert.deepEqual(report.loaded,[...sources].sort());
assert.equal(sha(wav),report.sha256);
assert.deepEqual(audioInfo(wav),{rate:report.rate,duration:report.duration,peak:report.peak});
assert.ok((await readFile(file('speech-screen.jpg'))).length>1000);
console.log('Speech file verified',report);
