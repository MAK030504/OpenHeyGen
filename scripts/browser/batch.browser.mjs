import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {unzipSync,strFromU8} from 'fflate';
import {button,expect,test} from './fixtures.mjs';
import {open,read,speech} from './recorded-project.mjs';

async function library(page,mode){
  const image=mode==='cast'?(await read('workflow.png')).toString('base64'):'';
  return page.evaluate(({mode,image})=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('ov-studio');
    q.onerror=()=>reject(q.error);
    q.onsuccess=()=>{
      const db=q.result,tx=db.transaction(['avatars','assets','projects','exports'],'readwrite');
      let result;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onerror=()=>reject(tx.error);
      const cast=tx.objectStore('avatars'),assets=tx.objectStore('assets'),projects=tx.objectStore('projects');
      if(mode==='cast'){
        const prev=cast.get('speaker');
        prev.onsuccess=()=>{
          const blob=new Blob([Uint8Array.from(atob(image),c=>c.charCodeAt(0))],{type:'image/png'});
          assets.put({id:'art',kind:'image',name:'Apple print',blob,createdAt:Date.now()});
          cast.put({...prev.result,id:'print',name:'Postcard',photoAssetId:'art'});
        };
        return;
      }
      const rows=JSON.parse(localStorage.getItem('ov.batch.queue.v1'));
      const first=projects.get(rows[0].id);
      first.onsuccess=()=>{
        const p=first.result;
        if(mode==='edit'){
          p.updatedAt++;
          p.title='A later edit kept by the batch';
          projects.put(p);
        }
        result={title:p.title,saved:p.scenes[0].take?.createdAt,rows};
        const videos=tx.objectStore('exports').getAll();
        videos.onsuccess=()=>result.exports=videos.result.map(v=>v.id);
      };
    };
  }),{mode,image});
}

async function archive(page){
  const event=page.waitForEvent('download');
  await button(page,'Download saved videos (.zip)').click();
  const zip=await event;
  expect(zip.suggestedFilename()).toBe('batch-videos.zip');
  const entries=unzipSync(await readFile(await zip.path()));
  const files=JSON.parse(strFromU8(entries['results.json']));
  for(const item of files.filter(f=>f.status==='done')){
    expect(item.name).toMatch(/^\d+-[\w-]+\.(mp4|webm)$/);
    const bytes=entries[item.name];
    expect(bytes.length).toEqual(item.bytes);
    expect(bytes.length).toBeGreaterThan(20000);
    const audio=await page.evaluate(async raw=>{
      const buffer=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
      const decoded=await new OfflineAudioContext(1,1,24000).decodeAudioData(buffer.buffer);
      return {duration:decoded.duration,voiced:decoded.getChannelData(0).some(s=>Math.abs(s)>.05)};
    },Buffer.from(bytes).toString('base64'));
    expect(audio.voiced).toBe(true);
    expect(Math.abs(audio.duration-speech.duration)).toBeLessThan(.4);
    item.sha256=createHash('sha256').update(bytes).digest('hex');
    item.audio=audio;
  }
  expect(Object.keys(entries)).toHaveLength(files.filter(f=>f.name).length+1);
  return files;
}
for(const width of [1440,390]) test('batch keeps finished work and downloads the right versions at '+width,async({page})=>{
  test.setTimeout(95000);
  const full=width===1440;
  await open(page,width);
  await library(page,'cast');
  await page.goto('./#/batch');
  await page.reload();
  const shot=async name=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(process.env.RECORD_BATCH==='yes')await page.screenshot({path:'docs/screens/batch-'+name+'-'+width+'.jpg',quality:90,animations:'disabled'});
  };
  await page.getByLabel('Project Name').fill('Autumn update');
  await page.getByLabel('Text of script 1').fill(speech.text);
  await page.getByLabel('Narration').selectOption('words');
  await expect(button(page,'Generate 2 Videos')).toBeEnabled();
  await shot('setup');
  const confirmations=[];
  page.on('dialog',dialog=>{confirmations.push(dialog.message());void dialog.accept();});
  const active=page.locator('.bt [role=status]');
  await button(page,'Generate 2 Videos').click();
  await expect(active).toHaveText(/Video 1 of 2 · (Rendering|\d+%)/,{timeout:10000});
  expect(confirmations[0]).toMatch(/Render 2 videos .*Generate 2 scenes. Estimated total free/);
  let partial;
  if(full){
    const first=await library(page,'read');
    expect(first.saved).toBeTruthy();
    await button(page,'Stop batch').click();
    await expect.poll(async()=>(await library(page,'read')).rows[0].status).toBe('paused');
    await page.reload();
    await button(page,'Review and resume').click();
    await expect(active).toHaveText(/Video 1 of 2 · (Rendering|\d+%)/,{timeout:10000});
    expect(confirmations[1]).toContain('Generate 1 scene.');
    const other=await page.context().newPage();
    await other.goto('./#/projects');
    await library(other,'edit');
    await other.close();
    await expect(button(page,'Retry video 1')).toBeEnabled({timeout:30000});
    const interrupted=await library(page,'read');
    expect(interrupted.rows.map(r=>r.status)).toEqual(['failed','done']);
    expect(interrupted.title).toBe('A later edit kept by the batch');
    expect(interrupted.saved).toBe(first.saved);
    partial=await archive(page);
    expect(partial.map(f=>f.status)).toEqual(['failed','done']);
    await page.reload();
    await button(page,'Retry video 1').click();
    await expect(active).toHaveText(/Video 1 of 2 · (Rendering|\d+%)/,{timeout:10000});
    expect(confirmations[2]).toContain('Generate 0 scenes');
  }
  await expect(page.getByText('2 of 2 videos saved')).toBeVisible({timeout:30000});
  await page.reload();
  await page.getByRole('region',{name:'Batch results'}).scrollIntoViewIfNeeded();
  await shot('results');
  const result=await library(page,'read');
  expect(result.rows.map(r=>r.output).sort()).toEqual(result.exports.sort());
  const files=await archive(page);
  expect(files.map(f=>f.status)).toEqual(['done','done']);
  expect(files[0].sha256).not.toBe(files[1].sha256);
  if(full){
    expect(files[1].sha256).toEqual(partial[1].sha256);
    if(process.env.RECORD_BATCH==='yes')await writeFile('docs/local-runs/batch.json',JSON.stringify({confirmations,partial,files},null,2)+'\n');
  }
  const info=page.locator('.bt-runner');
  await info.locator('summary').click();
  await expect(info).toContainText('npm run render:batch -- input-folder output-folder');
  await info.scrollIntoViewIfNeeded();
  if(process.env.RECORD_RUNNER_BATCH==='yes') await page.screenshot({path:'docs/screens/batch-runner-'+width+'.jpg',quality:90,animations:'disabled'});
  await button(page,'Clear queue').click();
  await expect(page.getByText('2 of 2 videos saved')).toHaveCount(0);
  await page.goto('./#/videos');
  await expect(page.getByText('Autumn update',{exact:false}).first()).toBeVisible();
});
