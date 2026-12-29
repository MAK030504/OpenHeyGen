import {build} from 'vite';
import {expect,test} from './fixtures.mjs';

let code;
test.beforeAll(async()=>{
  const output=await build({
    configFile:false, logLevel:'error', define:{'process.env.NODE_ENV':JSON.stringify('production')},
    build:{write:false, lib:{entry:'scripts/browser/codec-exports.ts',name:'BrowserMedia',formats:['iife']}},
  });
  code=output[0].output.find(chunk=>chunk.type==='chunk' && chunk.isEntry).code;
});
async function load(page){
  await page.route('**/media-check.js',route=>route.fulfill({contentType:'text/javascript',body:code}));
  await page.goto('./');
  await page.addScriptTag({url:'./media-check.js'});
}
for(const format of ['webm','mp4','quicktime'])test('trim, paint, resample and dub '+format+' with real browser codecs',async({page})=>{
  test.setTimeout(55000);
  await load(page);
  const result=await page.evaluate(async format=>{
    const {movie,convert,inspect,inputTracks,withFrames,extractSpeech,dub}=window.BrowserMedia;
    const signal=new AbortController().signal;
    const noop=()=>{};
    const sound=(hz,rate=44100,length=1.5)=>{
      const buffer=new AudioBuffer({sampleRate:rate,length:rate*length,numberOfChannels:2});
      for(let channel=0;channel<2;channel++){
        const data=buffer.getChannelData(channel);
        for(let i=0;i<data.length;i++)data[i]=(i/rate<.75||hz===650) ? .25*Math.sin(i*hz*2*Math.PI/rate) : 0;
      }
      return buffer;
    };
    const fps=24;
    let source=await movie(320,180,1.5,(g,t)=>{
      g.fillStyle=t<.5?'#ec0000':'#0000ed';
      g.fillRect(0,0,320,180);
    },signal,noop,{audio:sound(320),mp4:format!=='webm'});
    if(format==='quicktime'){
      // Minimal ISO QuickTime fixture using the AVC/AAC tracks just encoded above.
      const bytes=new Uint8Array(await source.arrayBuffer());
      if(String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error('Expected a file type box');
      bytes.set(new TextEncoder().encode('qt  '),8);
      source=new Blob([bytes],{type:'video/quicktime'});
    }
    const media=await inspect(source,'Source');
    const {frames,hasAudio,audio}=await inputTracks(media,signal);
    const samples=await extractSpeech(media,signal);
    const progress=[];
    const out=await convert(media,{
      width:180,height:180,start:.25,end:1.25,rate:24,mp4:format==='webm',
      paint:(ctx,t)=>{
        if(t>=.42 && t<.66){ctx.fillStyle='#00ee00';ctx.fillRect(0,0,50,50);}
      },
    },signal,n=>progress.push(n));
    const clip=await inspect(out,'Trim');
    const trimmed=await extractSpeech(clip,signal);
    const image=await withFrames(clip,signal,async frame=>{
      const c=document.createElement('canvas');c.width=c.height=180;
      const g=c.getContext('2d',{willReadFrequently:true}),pixels=[];
      for (const t of [.15,.57,.84]) {
        g.drawImage(await frame(t),0,0);
        const d=g.getImageData(18,18,1,1).data;
        pixels.push(d[1]>160?'green':d[0]>160?'red':d[2]>160?'blue':'other');
      }
      return pixels;
    });
    const volume=(data,t)=>{
      const point=Math.floor(t*16000), part=data.slice(point,point+1600);
      return Math.sqrt(part.reduce((n,v)=>n+v*v,0)/part.length);
    };
    const dubbed=await dub(clip,[{start:.2,end:.8,text:'Test'}],sound(650,48000,1),signal,noop,true);
    const mix=await extractSpeech(await inspect(dubbed,'Dub'),signal);
    const slow=await inspect(await convert(media,{width:320,height:180,start:.25,end:.75,slow:2},signal,noop),'Slow');
    const slower=await inputTracks(slow,signal);
    return {frames:frames.length, aim:fps*1.5,hasAudio,seconds:media.seconds,channels:audio?.numberOfChannels,
      dim:[clip.width,clip.height],length:clip.seconds,container:out.type,image,
      start:volume(samples,.05),early:volume(trimmed,.25),late:volume(trimmed,.75),dub:volume(mix,.75),
      progress,slow:slow.seconds,noAudio:!slower.hasAudio};
  },format);
  expect(result.frames).toBe(result.aim);
  expect(result.hasAudio).toBe(true);
  expect(result.channels).toBe(2);
  expect(Math.abs(result.seconds-1.5)).toBeLessThan(.09);
  expect(result.dim).toEqual([180,180]);
  expect(result.container).toBe(format==='webm'?'video/mp4':'video/webm');
  expect(Math.abs(result.length-1)).toBeLessThan(.09);
  expect(result.image).toEqual(['red','green','blue']);
  expect(result.start).toBeGreaterThan(.11);
  expect(result.early).toBeGreaterThan(.11);
  expect(result.late).toBeLessThan(.005);
  expect(result.dub).toBeGreaterThan(.11);
  expect(result.progress.at(-1)).toBe(1);
  expect(result.progress).toEqual([...result.progress].sort((a,b)=>a-b));
  expect(Math.abs(result.slow-1)).toBeLessThan(.1);
  expect(result.noAudio).toBe(true);
});

test('a cancelled encoder drops its queue and a new one can start',async({page})=>{
  await load(page);
  const result=await page.evaluate(async()=>{
    const {movie,inspect}=window.BrowserMedia;
    const stop=new AbortController();
    let count=0,failed=false;
    try{
      await movie(256,144,3,()=>{if(++count===3)stop.abort();},stop.signal,()=>{});
    }catch(error){failed=error.name==='AbortError';}
    const next=await movie(256,144,.25,()=>{},new AbortController().signal,()=>{});
    return {count,failed,width:(await inspect(next,'New')).width};
  });
  expect(result).toEqual({count:3,failed:true,width:256});
});

for(const width of [1440,390])test('the three local video tools export a real uploaded clip at '+width,async({page})=>{
  test.setTimeout(70000);
  await page.setViewportSize({width,height:860});
  await load(page);
  const input=Buffer.from(await page.evaluate(async()=>{
    const {movie}=window.BrowserMedia;
    const blob=await movie(320,180,1,(ctx,t)=>{
      ctx.fillStyle='#082733'; ctx.fillRect(0,0,320,180);
      ctx.fillStyle='#36cc7a'; ctx.fillRect(Math.floor(t*140),30,100,130);
    },new AbortController().signal,()=>{});
    return [...new Uint8Array(await blob.arrayBuffer())];
  }));
  const btn=name=>page.getByRole('button',{name,exact:true});
  for(const tool of ['upscale','clipping','remix']){
    await page.goto('./#/'+tool);
    await page.locator('main input[type=file][accept*="video/"]').first().setInputFiles({
      name:'Moving rectangles.webm',mimeType:'video/webm',buffer:input,
    });
    if(tool==='upscale'){
      await btn('Resolution: 4K').click();
      await page.getByRole('radio',{name:'Original size'}).click();
      await page.keyboard.press('Escape');
      await btn('Enhance').click();
    }else if(tool==='clipping'){
      await page.getByLabel('Start (s)').fill('.1');
      await page.getByLabel('End (s)').fill('.9');
      await btn('Export clip').click();
    }else{
      // This synthetic clip contains only rectangles.
      page.once('dialog',async dialog=>{
        if(dialog.message()==='Do all people in this video agree to the edit?')await dialog.accept();
        else await dialog.dismiss();
      });
      await btn('Remix').click();
    }
    const film=page.locator('.mg-result video');
    await expect(film).toHaveJSProperty('videoWidth',tool==='clipping'?720:320,{timeout:16000});
    await expect(film).toHaveJSProperty('videoHeight',tool==='clipping'?1280:180);
    expect(Math.abs(await film.evaluate(v=>v.duration)-(tool==='clipping' ? .8 : 1))).toBeLessThan(.065);
    await film.evaluate(async video=>{
      await new Promise((resolve,reject)=>{
        video.onseeked=resolve;
        video.onerror=()=>reject(Error('Could not seek the exported video'));
        video.currentTime=video.duration/2;
      });
    });
    await expect.poll(()=>film.evaluate(video=>video.readyState)).toBeGreaterThanOrEqual(2);
    await film.scrollIntoViewIfNeeded();
    if(process.env.RECORD_WORKSPACE==='yes')await page.screenshot({path:'docs/screens/codecs-'+tool+'-'+width+'.jpg',quality:88,animations:'disabled'});
  }
});
