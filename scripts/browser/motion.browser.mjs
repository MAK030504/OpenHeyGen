import {readFile,writeFile} from 'node:fs/promises';
import {button,expect,test} from './fixtures.mjs';
import {open,speech} from './recorded-project.mjs';

async function layers(page,insert=false){
  return page.evaluate(insert=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('ov-studio');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      let project;
      const tx=db.transaction('projects','readwrite');
      tx.onerror=()=>reject(tx.error);
      tx.oncomplete=()=>{db.close();resolve(project);};
      const store=tx.objectStore('projects'),q=store.get(location.hash.split('/').at(-1));
      q.onsuccess=()=>{
        project=q.result;
        if(insert){
          const shape={type:'shape',shape:'rect',x:.1,w:.12,h:.12,from:0,to:1};
          // Keep the illustration outside the two scan lines used for exact colour checks.
          Object.assign(project.scenes[0].layout,{scale:.32,y:.47});
          project.scenes[0].elements=[
            {...shape,name:'Signal',id:'red',y:.13,color:'#ff1e1e'},
            {...shape,name:'Echo',id:'green',y:.72,color:'#19ec31'}];
          project.scenes[0].background={kind:'color',color:'#101018'};
          store.put(project);
        }
      };
    };
  }),insert);
}
async function position(page,label,value){
  const box=page.getByRole('textbox',{name:label+', %',exact:true});
  await box.fill(String(value));
  await box.blur();
  await expect(box).toHaveValue(String(value));
}
async function sample(target,x,y){
  return target.first().evaluate((canvas,{x,y})=>Array.from(canvas.getContext('2d').getImageData(canvas.width*x,canvas.height*y,1,1).data).slice(0,3),{x,y});
}

for(const width of [1440,390])test('timed motion, reusable effects and original layer selection at '+width,async({page})=>{
  test.setTimeout(55000);
  await open(page,width);
  await layers(page,true);
  await page.reload();
  await expect(button(page,'Play the recording')).toBeVisible();
  const phone=width===390;
  const show=async()=>{
    if(phone)await button(page,'Tools').click();
    await button(page,'AI Tools').click();
  };
  await show();
  await button(page,/^Motion Designer/).click();
  await page.getByRole('combobox',{name:'Layer',exact:true}).selectOption('red');
  await page.getByRole('textbox',{name:'Direction',exact:true}).fill('Move right 50% and back linear');
  await expect(page.getByText(/3 keyframes/)).toBeVisible();
  await button(page,'Apply motion').click();
  await button(page,'Edit keyframes').click();
  await button(page,'50%').click();
  await position(page,'Scale',150);
  await position(page,'Point opacity',60);
  await page.getByLabel('Motion to next point').selectOption('hold');
  const stage=page.locator('.ed-stage canvas'),thumb=page.locator('canvas.ed-thumb');
  await expect.poll(async()=>(await sample(stage,.66,.19))[0]).toBeGreaterThan(148);
  expect((await sample(stage,.66,.19))[0]).toBeLessThan(177);
  await expect.poll(async()=>(await sample(thumb,.66,.19))[0]).toBeGreaterThan(133);
  const selection=page.locator('.ed-box[aria-label="Signal"]');
  await expect.poll(()=>selection.evaluate(el=>parseFloat(el.style.left))).toBeCloseTo(57,1);
  await expect.poll(()=>selection.evaluate(el=>parseFloat(el.style.width))).toBeCloseTo(18,1);
  await position(page,'Layer time',75);
  await expect.poll(async()=>(await sample(stage,.66,.19))[0]).toBeGreaterThan(148);
  await button(page,'Add keyframe').click();
  await expect(button(page,'75%')).toBeVisible();
  await button(page,'Remove keyframe').click();
  await expect(button(page,'75%')).toHaveCount(0);
  await button(page,'50%').click();
  await page.locator('summary').filter({hasText:'Saved motion'}).click();
  await page.getByLabel('Motion name').fill('Sweep back');
  await button(page,'Save motion').click();
  await page.getByLabel('Animate layer').selectOption('green');
  await button(page,'Apply Sweep back').click();
  await expect(button(page,'50%')).toHaveAttribute('aria-pressed','true');
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  const saved=await layers(page);
  const [red,green]=saved.scenes[0].elements;
  expect(red.keyframes).toEqual(green.keyframes);
  expect(red.keyframes[1]).toEqual({at:.5,dx:.5,dy:0,scale:1.5,opacity:.6,curve:'hold'});
  expect(green.keyframes).toEqual(saved.motionPresets[0].effects.keyframes);
  await page.reload();
  await expect(page.getByLabel('Animate layer')).toHaveValue('green');
  await expect(button(page,'50%')).toHaveAttribute('aria-pressed','true');
  await button(page,'Close AI Tools').click();
  if(phone)await button(page,'Script').click();
  await expect(button(page,'Play the recording')).toBeVisible();
  await show();
  await button(page,/^Keyframes/).click();
  await page.getByLabel('Animate layer').selectOption('red');
  await button(page,'50%').click();
  await expect(page.getByRole('textbox',{name:'Point opacity, %'})).toHaveValue('60');
  if(process.env.RECORD_MOTION==='yes')await page.screenshot({path:'docs/screens/studio-motion-'+width+'.jpg',quality:90,animations:'disabled'});
  if(phone)return;
  await position(page,'Layer time',0);
  await expect.poll(async()=>(await sample(stage,.16,.19))[0]).toBeGreaterThan(235);
  await button(page,'Play preview').click();
  await expect(button(page,'Pause')).toBeVisible();
  await expect.poll(async()=>(await sample(stage,.66,.19))[0]).toBeGreaterThan(145);
  await button(page,'Pause').click();
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  await button(dialog,'Generate 1 scene').click();
  await expect(button(dialog,'Export video')).toBeVisible({timeout:20000});
  if(await button(dialog,'WebM').count())await button(dialog,'WebM').click();
  await button(dialog,'Export video').click();
  await expect(button(dialog,'Download')).toBeVisible({timeout:23000});
  const event=page.waitForEvent('download');
  await button(dialog,'Download').click();
  const blob=await readFile(await (await event).path());
  const frames=await page.evaluate(async({data,duration})=>{
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'video/webm'}));
    const video=document.createElement('video');
    video.muted=true;
    await new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=reject;video.src=url;});
    const canvas=document.createElement('canvas');
    canvas.width=320;canvas.height=180;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const rows=[];
    for(const at of [.05,.25,.55,.84]){
      await new Promise(resolve=>{video.onseeked=resolve;video.currentTime=at*duration;});
      ctx.drawImage(video,0,0,320,180);
      const stripe=(y,c)=>{
        const view=ctx.getImageData(0,Math.floor(180*y),320,1).data;
        const x=[];
        for(let i=0;i<320;i++)if(view[i*4+c]>100&&view[i*4+(1-c)]<85)x.push(i);
        return {x:(x[0]+x.at(-1))/640,width:x.length/320,peak:Math.max(...x.map(i=>view[4*i+c]))};
      };
      rows.push({at,red:stripe(.19,0),green:stripe(.76,1)});
    }
    URL.revokeObjectURL(url);
    return rows;
  },{data:blob.toString('base64'),duration:speech.duration});
  for(const [i,frame]of frames.entries())for(const layer of [frame.red,frame.green]){
    expect(Math.abs(layer.x-[.21,.41,.66,.66][i]),JSON.stringify(frames)).toBeLessThan(.035);
    expect(Math.abs(layer.width-[.126,.15,.18,.18][i])).toBeLessThan(.025);
    if(i>=2)expect(layer.peak).toBeLessThan(180);
    if(i===0)expect(layer.peak).toBeGreaterThan(200);
  }
  if(process.env.RECORD_MOTION==='yes')await writeFile('docs/local-runs/motion.json',JSON.stringify({frames,bytes:blob.length},null,2)+'\n');
});
