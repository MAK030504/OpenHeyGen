import {button,expect,test} from './fixtures.mjs';
import {open} from './recorded-project.mjs';

async function media(page,step){
  return page.evaluate(step=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction(['projects','assets'],'readwrite');
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onerror=()=>reject(tx.error);
      const projects=tx.objectStore('projects'), assets=tx.objectStore('assets');
      const req=projects.get(location.hash.split('/').pop());
      let result;
      req.onsuccess=()=>{
        const project=req.result;
        const [a]=project.scenes;
        result=project.scenes.map(s=>s.take?.createdAt || null);
        if(step==='three'){
          project.scenes.push({...a,id:'second',script:'Second take.'},{...a,id:'third',script:'Last take.'});
          projects.put(project);
        }
        if(step==='missing-take'){
          a.take.segments[0].audioAssetId='missing';
          projects.put(project);
        }
        if(step==='missing-input')assets.delete('words');
        if(step==='missing-avatar')assets.delete('fruit');
        if(step==='withdraw'){
          const r=assets.get('words');
          r.onsuccess=()=>assets.put({...r.result,consent:undefined});
        }
      };
    };
  }),step);
}

async function screen(page,state,width){
  if(process.env.RECORD_WORKSPACE!=='yes')return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'docs/screens/studio-generation-'+state+'-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
}

for(const width of [1440,390])test('cancel the second scene, reload and resume only unfinished work at '+width,async({page})=>{
  await open(page,width);
  await media(page,'three');
  await page.reload();
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  await expect(dialog.getByText(/Estimated cost: free/)).toBeVisible();
  // Pause the second native WAV decode until cancellation is observed.
  await page.evaluate(()=>{
    let count=0;
    const read=OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData=async function(...args){
      if(++count===2)await new Promise(resolve=>window.release=resolve);
      return read.apply(this,args);
    };
  });
  await button(dialog,'Generate 3 scenes').click();
  const rows=dialog.locator('.ed-plan li');
  await expect(rows.nth(0)).toContainText('Up to date');
  await expect(rows.nth(1)).toContainText('Reading the recording');
  await expect(rows.nth(2)).toContainText('Waiting');
  await screen(page,'progress',width);
  await button(dialog,'Cancel').click();
  await expect(rows.nth(1)).toContainText('Cancelled. Finished parts are kept.');
  await expect(rows.nth(2)).toContainText('Not started.');
  await page.evaluate(()=>window.release());
  await expect.poll(()=>media(page,'read')).toEqual([expect.any(Number),null,null]);
  const [createdAt]=await media(page,'read');
  await page.reload();
  await button(page,'Generate').click();
  await expect(rows.nth(0)).toContainText('Up to date');
  await button(dialog,'Generate 2 scenes').click();
  await expect(button(dialog,'Export video')).toBeVisible();
  await expect.poll(()=>media(page,'read')).toEqual([createdAt,expect.any(Number),expect.any(Number)]);
  await screen(page,'ready',width);
  await expect(dialog.getByText('Up to date',{exact:true})).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
});

test('a missing take can be rebuilt and a missing recording or avatar must be replaced',async({page})=>{
  await open(page,1440);
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  await button(dialog,'Generate 1 scene').click();
  await expect(button(dialog,'Export video')).toBeVisible();
  await expect.poll(()=>media(page,'read')).toEqual([expect.any(Number)]);
  const [first]=await media(page,'read');
  await media(page,'missing-take');
  await page.reload();
  await button(page,'Generate').click();
  await expect(dialog.getByText(/Part of the saved take is missing/)).toBeVisible();
  await expect(button(dialog,'Export video')).toHaveCount(0);
  await button(dialog,'Generate 1 scene').click();
  await expect(button(dialog,'Export video')).toBeVisible();
  await expect.poll(async()=>(await media(page,'read'))[0]).toBeGreaterThan(first);
  for(const [step,message] of [['withdraw',/Confirm whose voice/],['missing-input',/The recording is missing/],['missing-avatar',/avatar picture is missing/]]){
    await media(page,step);
    await page.reload();
    await button(page,'Generate').click();
    await expect(dialog.getByText(message)).toBeVisible();
    await expect(button(dialog,'Export video')).toHaveCount(0);
    await expect(button(dialog,'Generate 1 scene')).toHaveCount(0);
  }
});

test('a failed local decode shows a retry without repeating earlier scenes',async({page})=>{
  await open(page,1440);
  await media(page,'three');
  await page.reload();
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  await expect(button(dialog,'Generate 3 scenes')).toBeVisible();
  await page.evaluate(()=>{
    let n=0;
    const read=OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData=async function(...args){
      if(++n===2)throw Error('Cannot read this recording.');
      return read.apply(this,args);
    };
  });
  await button(dialog,'Generate 3 scenes').click();
  await expect(button(dialog,/Retry/)).toBeVisible();
  await expect.poll(()=>media(page,'read')).toEqual([expect.any(Number),null,expect.any(Number)]);
  const [first,,last]=await media(page,'read');
  await button(dialog,/Retry/).click();
  await expect(button(dialog,'Export video')).toBeVisible();
  await expect.poll(()=>media(page,'read')).toEqual([first,expect.any(Number),last]);
});
