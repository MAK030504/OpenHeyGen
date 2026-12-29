import {readFile} from 'node:fs/promises';
import {button,createVideo,expect,test} from './fixtures.mjs';

const read=name=>readFile(new URL('../../docs/local-runs/'+name,import.meta.url));
const speech=JSON.parse((await read('speech.json')).toString());
const source=(await read('speech.wav')).toString('base64');
const picture=(await read('pixel.png')).toString('base64');
const postcard=await read('postcard.mp4');

async function screen(page,name,width){
  if(process.env.RECORD_WORKSPACE!=='yes')return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'docs/screens/studio-captions-'+name+'-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
}
async function open(page,width){
  await page.setViewportSize({width,height:860});
  await page.goto('./');
  await createVideo(page,speech.text);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  // Attach the two locally generated assets to a fresh project. No new model runs.
  await page.evaluate(({picture,source})=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction(['projects','assets','avatars'],'readwrite');
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onerror=()=>reject(tx.error);
      const req=tx.objectStore('projects').get(location.hash.split('/').pop());
      const createdAt=Date.now(),consent={basis:'synthetic',attestedAt:createdAt};
      const blob=(raw,type)=>new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type});
      tx.objectStore('assets').put({id:'fruit',kind:'image',name:'Apple',blob:blob(picture,'image/png'),createdAt});
      tx.objectStore('assets').put({id:'words',kind:'audio',name:'Heart recording',blob:blob(source,'audio/wav'),createdAt,consent});
      tx.objectStore('avatars').put({id:'speaker',name:'Orchard',photoAssetId:'fruit',consent,createdAt});
      req.onsuccess=()=>{
        const p=req.result,s=p.scenes[0];
        s.background={kind:'color',color:'#18334a'};
        Object.assign(s.layout,{mode:'circle',scale:.55,x:.5,y:.32});
        s.avatarId='speaker';
        s.audioAssetId='words';
        tx.objectStore('projects').put(p);
      };
    };
  }),{source,picture});
  await page.reload();
  await expect(button(page,'Play the recording')).toBeVisible();
}

async function download(page,target){
  const event=page.waitForEvent('download');
  await target.click();
  const file=await event;
  return {name:file.suggestedFilename(),bytes:await readFile(await file.path())};
}
async function sidecar(page,vtt){
  await button(page,'Project menu').click();
  return download(page,page.getByRole('menuitem',{name:vtt?/Export WebVTT/:/Export captions/}));
}
const slider=(page,name)=>page.getByRole('slider',{name,exact:true});
const burn=page=>page.getByRole('switch',{name:'Burn into video'});

for(const width of [1440,390]){
  const phone=width===390;
  test('captions scale and keep a safe area across portrait and landscape at '+width,async({page})=>{
    await open(page,width);
    await button(page,'Portrait 9:16').click();
    if(phone)await button(page,'Tools').click();
    await button(page,'Captions').click();
    await button(page,'Marker captions').click();
    await slider(page,'Caption size').press('ArrowRight');
    await slider(page,'Safe margin').press('End');
    await slider(page,'Height on screen').press('End');
    await expect(slider(page,'Caption size')).toHaveValue('1.05');
    await expect(slider(page,'Safe margin')).toHaveValue('0.2');
    await burn(page).uncheck();
    await screen(page,'controls',width);
    if(phone)await button(page,'Canvas').click();
    else await button(page,'Close Captions').click();
    const stage=page.locator('.ed-stage canvas');
    const painted=()=>stage.evaluate(canvas=>{
      const {width,height}=canvas;
      const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
      let left=1,right=0,bottom=0;
      for(let y=Math.floor(height*.5);y<height;y+=2)for(let x=0;x<width;x+=2){
        const i=(y*width+x)*4;
        if(pixels[i]>235 && pixels[i+1]>215 && pixels[i+2]>150 && pixels[i+2]<230){
          left=Math.min(left,x/width);right=Math.max(right,x/width);bottom=Math.max(bottom,y/height);
        }
      }
      return {left,right,bottom};
    });
    for(const shape of ['Portrait 9:16','Landscape 16:9']){
      await button(page,shape).click();
      await expect.poll(async()=>(await painted()).bottom).toBeGreaterThan(.6);
      const box=await painted();
      expect(box.bottom).toBeLessThanOrEqual(.8);
      expect(box.left).toBeGreaterThanOrEqual(.2);
      expect(box.right).toBeLessThanOrEqual(.8);
      if(shape.startsWith('Portrait'))await screen(page,'canvas',width);
    }
    await button(page,/Save now/).click();
    await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
    await page.reload();
    if(phone)await button(page,'Tools').click();
    await button(page,'Captions').click();
    await expect(burn(page)).not.toBeChecked();
    await expect(slider(page,'Safe margin')).toHaveValue('0.2');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  });
}

async function rendered(page,generate){
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  if(generate)await button(dialog,'Generate 1 scene').click();
  await button(dialog,'Export video').click();
  const save=button(dialog,'Download');
  await expect(save).toBeVisible({timeout:30_000});
  const file=await download(page,save);
  expect(file.name).toMatch(/\.webm$/);
  await button(dialog,'Close').click();
  return page.evaluate(async data=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const audio=new AudioContext();
    const decoded=await audio.decodeAudioData(bytes.buffer.slice(0));
    const samples=decoded.getChannelData(0);
    const rms=Math.sqrt(samples.reduce((sum,s)=>sum+s*s,0)/samples.length);
    await audio.close();
    const video=document.createElement('video');
    const url=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));
    video.muted=true;
    const ready=new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=reject;});
    video.src=url;
    await ready;
    await new Promise(resolve=>{video.onseeked=resolve;video.currentTime=1;});
    const canvas=document.createElement('canvas');
    canvas.width=640;
    canvas.height=360;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(video,0,0,640,360);
    const pixels=ctx.getImageData(0,200,640,160).data;
    let marker=0;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]>235&&pixels[i+1]>215&&pixels[i+2]>150&&pixels[i+2]<230)marker++;
    URL.revokeObjectURL(url);
    return {marker,rms,duration:decoded.duration};
  },file.bytes.toString('base64'));
}

test('local speech survives optional burn-in with downloadable SRT and WebVTT',async({page})=>{
  test.setTimeout(120000);
  await page.addInitScript(()=>{
    const supported=MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported=type=>!type.startsWith('video/mp4') && supported(type);
  });
  await open(page,1440);
  await button(page,'Captions').click();
  await button(page,'Marker captions').click();
  const on=await rendered(page,true);
  expect(on.marker).toBeGreaterThan(500);
  for(const vtt of [false,true]){
    const {name,bytes}=await sidecar(page,vtt);
    expect(name.endsWith(vtt?'.vtt':'.srt')).toBe(true);
    const content=bytes.toString();
    expect(content.startsWith('WEBVTT')).toBe(vtt);
    expect(content).toContain(vtt?'00:00:05.485':'00:00:05,485');
    expect(content).toContain('This is our English voice.');
    expect(content).toContain('You can turn these words into a short video.');
  }
  await burn(page).uncheck();
  const off=await rendered(page,false);
  expect(off.marker).toBeLessThan(100);
  for(const row of [on,off]){
    expect(row.rms).toBeGreaterThan(.002);
    expect(Math.abs(row.duration-speech.duration)).toBeLessThan(.4);
  }
});

for(const width of [1440,390])test('edit and round-trip captions for a local MP4 at '+width,async({page})=>{
  await page.setViewportSize({width,height:860});
  await page.goto('./#/tool/ai-captions');
  await page.locator('input[type=file]').first().setInputFiles({name:'Postcard.mp4',mimeType:'video/mp4',buffer:postcard});
  const load=page.getByLabel('Import SRT, VTT or text');
  const text='1\n00:00:00,000 --> 00:00:02,200\nOur first card\n\n2\n00:00:02,200 --> 00:00:04,800\nAn apple from the orchard';
  await load.setInputFiles({name:'Card.srt',mimeType:'application/x-subrip',buffer:Buffer.from(text)});
  const first=page.getByLabel('Caption 1',{exact:true});
  await expect(first).toHaveValue('Our first card');
  await first.fill('A postcard from the orchard');
  await button(page,'Split').first().click();
  await expect(page.getByLabel('Caption 3',{exact:true})).toHaveValue('An apple from the orchard');
  await button(page,'Merge next').first().click();
  await expect(first).toHaveValue('A postcard from the orchard');
  const start=page.getByLabel('start 2',{exact:true});
  await start.fill('1');
  await expect(button(page,'Download SRT')).toBeDisabled();
  await start.fill('2.36');
  await page.getByLabel('Caption style').selectOption('5');
  await slider(page,'Caption position').press('Home');
  await expect(slider(page,'Caption position')).toHaveValue('12');
  await button(page,'Mute video').click();
  await button(page,'Play video').click();
  await expect.poll(()=>page.locator('.ht-player video').evaluate(el=>el.currentTime)).toBeGreaterThan(.1);
  await button(page,'Pause video').click();
  await button(page,'Unmute video').click();
  await button(page,'Browser controls').click();
  await expect(page.locator('.ht-player video')).toHaveJSProperty('controls',true);
  await button(page,'Caption controls').click();
  await expect(page.locator('.ht-player video')).toHaveJSProperty('controls',false);
  await button(page,'Seek').last().click();
  await expect(page.locator('.ht-cues article').last()).toHaveAttribute('data-active','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await screen(page,'tool',width);
  const srt=await download(page,button(page,'Download SRT'));
  expect(srt.bytes.toString()).toContain('00:00:02,360 --> 00:00:04,800');
  const vtt=await download(page,button(page,'Download VTT'));
  expect(vtt.bytes.toString()).toContain('00:00:02.360 --> 00:00:04.800');
  await first.fill('Temporary');
  await load.setInputFiles({name:'Card.vtt',mimeType:'text/vtt',buffer:vtt.bytes});
  await expect(first).toHaveValue('A postcard from the orchard');
});
