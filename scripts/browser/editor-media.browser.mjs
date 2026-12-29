import {readFile} from 'node:fs/promises';
import {addWebmDuration} from '../../packages/studio-core/src/webm.ts';
import {button,createVideo,expect,test} from './fixtures.mjs';

const postcard=await readFile(new URL('../../docs/local-runs/postcard.mp4',import.meta.url));
const picture=(await readFile(new URL('../../docs/local-runs/pixel.png',import.meta.url))).toString('base64');
const wav=(await readFile(new URL('../../docs/local-runs/speech.wav',import.meta.url))).toString('base64');
const clip=page=>page.getByRole('region',{name:'Video layer'});
const point=async(page,field,t)=>{
  const input=clip(page).getByLabel(field+' (s)');
  await input.fill(String(t));
  await input.press('Enter');
  await expect(input).toHaveValue(String(t));
};
async function save(page){
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
}
async function open(page,width){
  await page.setViewportSize({width,height:860});
  await page.goto('./');
  await createVideo(page,'The basket is full. We will take it back to the farm.');
}
for(const width of [1440,390])test('clip controls, silent defaults and source times after reload at '+width,async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('ov.settings',JSON.stringify({theme:'dark'})));
  await open(page,width);
  const phone=width===390;
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  if(phone)await button(page,'Tools').click();
  await button(page,'Media').click();
  await page.getByLabel('Upload video',{exact:true}).setInputFiles({name:'Waves.mp4',mimeType:'video/mp4',buffer:postcard});
  await expect(clip(page)).toBeVisible();
  const loop=page.getByRole('switch',{name:'Loop excerpt'});
  const sound=page.getByRole('switch',{name:'Include clip audio'});
  await expect(sound).not.toBeChecked();
  await expect(loop).not.toBeChecked();
  await point(page,'Source start',1.3);
  await point(page,'Source end',2.75);
  await expect(clip(page)).toContainText('1.45s selected');
  await expect(clip(page)).toContainText('holds in silence');
  await loop.check();
  await button(page,'Fill frame').click();
  await sound.check();
  await page.getByRole('slider',{name:'Clip volume'}).press('ArrowRight');
  await expect(page.getByRole('slider',{name:'Clip volume'})).toHaveValue('0.51');
  if(process.env.RECORD_WORKSPACE==='yes'){
    await page.evaluate(()=>document.fonts.ready);
    await clip(page).getByRole('heading',{name:'Waves.mp4'}).scrollIntoViewIfNeeded();
    await page.screenshot({path:'docs/screens/studio-media-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
  }
  if(phone)await button(page,'Canvas').click();
  await button(page,'Trim on canvas').click();
  const start=page.getByRole('slider',{name:'Trim start'});
  const end=page.getByRole('slider',{name:'Trim end'});
  await expect(start).toHaveValue('1.3');
  await expect(end).toHaveValue('2.75');
  await start.press('ArrowRight');
  await expect(start).toHaveValue('1.31');
  await start.press('ArrowLeft');
  await expect(start).toHaveValue('1.3');
  const filmstrip=page.locator('.ed-interval canvas');
  await expect.poll(()=>filmstrip.evaluate(c=>c.getContext('2d').getImageData(555,36,1,1).data[3])).toBe(255);
  if(process.env.RECORD_WORKSPACE==='yes'){
    await page.screenshot({path:'docs/screens/studio-trim-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
  }
  await button(page,'Done').click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await save(page);
  await page.reload();
  if(phone)await button(page,'Tools').click();
  await button(page,'Layers').click();
  await button(page,'Select Waves.mp4').click();
  if(phone)await button(page,'Canvas').click();
  await button(page,'Trim clip').click();
  await expect(page.getByRole('slider',{name:'Clip volume'})).toHaveValue('0.51');
  await expect(loop).toBeChecked();
  await expect(button(page,'Fill frame')).toHaveAttribute('aria-pressed','true');
  await expect(clip(page).getByLabel('Source start (s)')).toHaveValue('1.3');
  await expect(clip(page).getByLabel('Source end (s)')).toHaveValue('2.75');
  await button(page,'Reset trim').click();
  await expect(clip(page).getByLabel('Source start (s)')).toHaveValue('0');
  await expect.poll(async()=>Number(await clip(page).getByLabel('Source end (s)').inputValue())).toBeGreaterThan(5);
});

// A square WebM with red handles, alternating green and blue frames, and local speech on green only.
// The source player is always muted. The exported waveform therefore comes from Studio's own mixer.
async function sourceClip(page,withDuration=true){
  const raw=await page.evaluate(async wav=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    const audio=new AudioContext();
    const scene=audio.createMediaStreamDestination();
    const src=audio.createBufferSource();
    src.buffer=await audio.decodeAudioData(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer);
    src.connect(scene);
    const stream=canvas.captureStream(24);
    stream.addTrack(scene.stream.getAudioTracks()[0]);
    const capture=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'});
    const chunks=[];
    capture.ondataavailable=e=>chunks.push(e.data);
    const done=new Promise(resolve=>{capture.onstop=resolve;});
    const start=performance.now();
    src.start(audio.currentTime+.5,.7,.55);
    capture.start();
    await new Promise(resolve=>{
      const next=()=>{
        const t=(performance.now()-start)/1000;
        ctx.fillStyle=t<.5 || t>1.7?'#e00000':t<1.1?'#00db00':'#0000e0';
        ctx.fillRect(0,0,256,256);
        if(t<2.2)requestAnimationFrame(next);
        else resolve();
      };
      next();
    });
    capture.stop();
    await done;
    stream.getTracks().forEach(t=>t.stop());
    await audio.close();
    const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
    let binary='';
    for(let i=0;i<bytes.length;i+=24576)binary+=String.fromCharCode(...bytes.subarray(i,i+24576));
    return btoa(binary);
  },wav);
  const recording=new Blob([Buffer.from(raw,'base64')],{type:'video/webm'});
  const blob=withDuration?await addWebmDuration(recording,2.2):recording;
  return {name:'Markers.webm',mimeType:'video/webm',buffer:Buffer.from(await blob.arrayBuffer())};
}
async function seed(page){
  await save(page);
  await page.evaluate(picture=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction(['projects','assets','avatars'],'readwrite');
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onerror=()=>reject(tx.error);
      const project=tx.objectStore('projects').get(location.hash.split('/').pop());
      const createdAt=Date.now(),consent={basis:'synthetic',attestedAt:createdAt};
      const blob=new Blob([Uint8Array.from(atob(picture),c=>c.charCodeAt(0))],{type:'image/png'});
      tx.objectStore('assets').put({id:'apple',name:'Apple',kind:'image',blob,createdAt});
      tx.objectStore('avatars').put({id:'presenter',name:'Fruit',photoAssetId:'apple',consent,createdAt});
      const wav=new ArrayBuffer(44+4*16000*2),d=new DataView(wav);
      const ascii=(at,s)=>[...s].forEach((c,i)=>d.setUint8(at+i,c.charCodeAt(0)));
      ascii(0,'RIFF');ascii(8,'WAVEfmt ');ascii(36,'data');
      for(const [at,n] of [[4,wav.byteLength-8],[16,16],[24,16000],[28,32000],[40,wav.byteLength-44]])d.setUint32(at,n,true);
      for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(at,n,true);
      tx.objectStore('assets').put({id:'quiet',name:'Four seconds',kind:'audio',blob:new Blob([wav],{type:'audio/wav'}),consent,createdAt});
      project.onsuccess=()=>{
        const data=project.result;
        Object.assign(data.scenes[0],{avatarId:'presenter',audioAssetId:'quiet'});
        tx.objectStore('projects').put(data);
      };
    };
  }),picture);
  await page.reload();
  await expect(button(page,'Play the recording')).toBeVisible();
}

test('source cuts, crop, loop and audible speech survive real browser preview and export',async({page})=>{
  test.setTimeout(90000);
  await page.addInitScript(()=>{
    const supported=MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported=type=>!type.startsWith('video/mp4') && supported(type);
  });
  await open(page,1440);
  await seed(page);
  await button(page,'Media').click();
  await page.getByLabel('Upload video',{exact:true}).setInputFiles(await sourceClip(page));
  await point(page,'Source start',.55);
  await point(page,'Source end',1.65);
  const stage=page.locator('.ed-stage canvas');
  const color=x=>stage.evaluate((canvas,x)=>{
    const rgb=canvas.getContext('2d').getImageData(x*canvas.width,canvas.height*.6,1,1).data;
    return rgb[1]>155&&rgb[0]<60?'green':rgb[2]>165&&rgb[0]<65?'blue':'other';
  },x);
  await expect.poll(()=>color(.5)).toBe('green');
  expect(await color(.1)).not.toBe('green');
  await button(page,'Fill frame').click();
  await expect.poll(()=>color(.1)).toBe('green');
  await page.getByRole('switch',{name:'Loop excerpt'}).check();
  await page.getByRole('switch',{name:'Include clip audio'}).check();
  await save(page);
  await button(page,'Play preview').click();
  await expect.poll(()=>color(.5),{timeout:8000,intervals:[75,100]}).toBe('blue');
  await expect.poll(()=>color(.5),{timeout:5000,intervals:[75,100]}).toBe('green');
  await button(page,'Pause').click();
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  await button(dialog,'Generate 1 scene').click();
  await button(dialog,'Export video').click();
  const download=button(dialog,'Download');
  await expect(download).toBeVisible({timeout:30000});
  const event=page.waitForEvent('download');
  await download.click();
  const asset=await event;
  expect(asset.suggestedFilename()).toMatch(/\.webm$/);
  const result=await page.evaluate(async data=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const audio=new AudioContext();
    const decoded=await audio.decodeAudioData(bytes.buffer.slice(0));
    const samples=decoded.getChannelData(0);
    const el=document.createElement('video');
    const url=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));
    el.muted=true;
    const ready=new Promise((resolve,reject)=>{el.onloadeddata=resolve;el.onerror=reject;});
    el.src=url;
    await ready;
    const canvas=document.createElement('canvas');
    canvas.width=160;
    canvas.height=90;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const rows=[];
    for(const t of [.26,.87,1.36,1.97,2.46,3.07]){
      await new Promise(resolve=>{el.onseeked=resolve;el.currentTime=t;});
      ctx.drawImage(el,0,0,160,90);
      const [r,g,b]=ctx.getImageData(14,54,1,1).data;
      const part=samples.slice((t-.09)*decoded.sampleRate,(t+.09)*decoded.sampleRate);
      const rms=Math.sqrt(part.reduce((sum,s)=>sum+s*s,0)/part.length);
      rows.push({t,r,g,b,rms});
    }
    URL.revokeObjectURL(url);
    await audio.close();
    return rows;
  },(await readFile(await asset.path())).toString('base64'));
  for(const [i,sample] of result.entries()){
    expect(sample.r,JSON.stringify(result)).toBeLessThan(80);
    if(i%2===0){
      expect(sample.g,JSON.stringify(result)).toBeGreaterThan(150);
      expect(sample.rms,JSON.stringify(result)).toBeGreaterThan(.002);
    }else{
      expect(sample.b,JSON.stringify(result)).toBeGreaterThan(150);
      expect(sample.rms,JSON.stringify(result)).toBeLessThan(.001);
    }
  }
});


test('an unindexed WebM gets its source duration from the browser decoder',async({page})=>{
  await open(page,1440);
  await button(page,'Media').click();
  await page.getByLabel('Upload video',{exact:true}).setInputFiles(await sourceClip(page,false));
  await expect(clip(page).getByLabel('Source end (s)')).toBeVisible();
  const end=Number(await clip(page).getByLabel('Source end (s)').inputValue());
  expect(end).toBeGreaterThan(1.8);
  expect(end).toBeLessThan(4);
  await point(page,'Source start',.7);
  await point(page,'Source end',1.5);
});
