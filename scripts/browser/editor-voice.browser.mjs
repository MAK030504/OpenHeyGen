import {readFile} from 'node:fs/promises';
import {button,createVideo,expect,test} from './fixtures.mjs';

const first='A green apple grows on a branch.';
const lines=first+'\n\nWe pick it in autumn.\n\nOur basket is full.';
const line=(page,n)=>page.getByRole('listitem',{name:'Scene '+n,exact:true});
const script=(page,n)=>page.getByLabel('Script for scene '+n,{exact:true});
const wav=async()=>(await readFile('docs/local-runs/speech.wav')).toString('base64');

async function open(page,width){
  await page.setViewportSize({width,height:860});
  await page.goto('./');
  await createVideo(page,lines);
  await expect(script(page,1)).toHaveValue(first);
}

async function choose(page,width){
  await button(line(page,1),'Choose voice').click();
  await button(page,'Choose a voice').click();
  await page.locator('.ed-voice').filter({hasText:'Heart'}).click();
  if(width===390) await button(page,'Script').click();
  await expect(button(line(page,1),'Heart')).toBeVisible();
}

for(const width of [1440,390]){
  test('a script edit stops a playing or unfinished sample at '+width,async({page})=>{
    // Delay one worker reply so the test can make a real edit mid-request. Chrome plays the local proof WAV.
    await page.addInitScript(base64=>{
      const blob=new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'audio/wav'});
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){ window.lastAudio=this; return play.call(this); };
      localStorage.setItem('ov.glossary',JSON.stringify([{id:'fruit',text:'apple',say:[{id:'a',language:'',text:'ap pull'}]}]));
      window.requests=[];
      window.stops=0;
      window.Worker=class{
        postMessage(job){
          window.requests.push(job.text);
          this.onmessage({data:{status:'Preparing local speech'}});
          if(window.requests.length>1) this.onmessage({data:{blob}});
        }
        terminate(){ window.stops++; }
      };
    },await wav());
    await open(page,width);
    await choose(page,width);
    const scene=line(page,1);
    const hear=button(scene,'Hear a sample of Heart');
    await hear.click();
    await expect(page.getByRole('dialog')).toContainText('stays on this device');
    await expect(page.getByRole('dialog')).toContainText('97 MB');
    if(process.env.RECORD_WORKSPACE==='yes'){
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:'docs/screens/studio-sample-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
    }
    await button(page,'Play sample').click();
    await expect(page.getByRole('dialog')).toContainText('Preparing local speech');
    await page.keyboard.press('Escape');
    await script(page,1).fill(first+' Listen.');
    await expect.poll(()=>page.evaluate(()=>window.stops)).toBe(1);
    await hear.click();
    await button(page,'Play sample').click();
    await expect(button(scene,'Stop the sample')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>window.lastAudio.currentTime)).toBeGreaterThan(.05);
    await script(page,1).focus();
    await script(page,1).evaluate(el=>el.setSelectionRange(7,7));
    await button(page,'Add a pause').click();
    await expect(script(page,1)).toHaveValue('A green… apple grows on a branch. Listen.');
    await expect(hear).toBeVisible();
    expect(await page.evaluate(()=>window.lastAudio.paused)).toBe(true);
    await expect(script(page,2)).toHaveValue('We pick it in autumn.');
    await script(page,1).fill(first+' Listen.');
    await button(scene,'Play a sample of Heart').click();
    await button(scene,'Stop the sample').click();
    const spoken=first.replace('apple','ap pull');
    expect(await page.evaluate(()=>window.requests)).toEqual([spoken,spoken+' Listen.']);
  });
}
test('applying a voice across scenes leaves an uploaded recording and its prior voice alone',async({page})=>{
  await open(page,1440);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  // Seed a recording directly without permission, so nothing can submit or process it.
  await page.evaluate(base64=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction(['assets','projects'],'readwrite');
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onerror=()=>reject(tx.error);
      const req=tx.objectStore('projects').get(location.hash.split('/').pop());
      req.onsuccess=()=>{
        const project=req.result;
        project.scenes[1].audioAssetId='recording';
        const blob=new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'audio/wav'});
        tx.objectStore('assets').put({id:'recording',name:'Original.wav',kind:'audio',blob,createdAt:Date.now()});
        tx.objectStore('projects').put(project);
      };
    };
  }),await wav());
  await page.reload();
  const recorded=line(page,2);
  await expect(button(recorded,'Play the recording')).toBeVisible();
  await choose(page,1440);
  await page.locator('summary').filter({hasText:'Use in All Scenes'}).click();
  await expect(page.getByText('Scenes with a recording keep their own voice.')).toBeVisible();
  await button(page,'This voice').click();
  await expect(button(line(page,3),'Heart')).toBeVisible();
  await expect(button(recorded,'Play the recording')).toBeVisible();
  await script(page,2).click();
  await expect(button(page,'Add a pause')).toHaveAttribute('aria-disabled','true');
  await button(recorded,'Remove the recording').click();
  await expect(button(recorded,'Choose voice')).toBeVisible();
});
