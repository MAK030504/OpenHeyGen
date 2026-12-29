import {readFile} from 'node:fs/promises';
import {button,expect,test} from './fixtures.mjs';
import {open} from './recorded-project.mjs';

const speech=await readFile(new URL('../../docs/local-runs/speech.wav',import.meta.url));
const route='./#/avatar';
const openStudio=page=>button(page,'Open in Studio');
async function read(page,action='read'){
  return page.evaluate(action=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('ov-studio');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction(['projects','assets','avatars'],'readwrite');
      let result;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onerror=()=>reject(tx.error);
      if(action==='read'){
        const get=tx.objectStore('projects').get(location.hash.split('/').pop());
        get.onsuccess=()=>{
          const p=get.result;
          result={aspect:p.aspect,scenes:p.scenes.map(s=>({script:s.script,avatar:s.avatarId,speaker:s.voice?.name,audio:s.audioAssetId,
            movement:s.layout.speechMotion,segments:s.take?.segments.length,duration:s.take?.durationSec}))};
        };
      } else {
        const faces=action==='withdraw-avatar';
        const store=tx.objectStore(faces?'avatars':'assets');
        const get=store.get(faces?'illustrated-Sage':'words');
        get.onsuccess=()=>store.put({...get.result,consent:{basis:'synthetic',attestedAt:0}});
      }
    };
  }),action);
}
async function screen(page,mode,width){
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  if(process.env.RECORD_AVATAR==='yes')await page.screenshot({path:'docs/screens/create-'+mode+'-'+width+'.jpg',quality:88});
}
for(const width of [1440,390]){
  test('avatar script, chosen voice, motion and shape reach Studio and recent projects at '+width,async({page})=>{
    await page.setViewportSize({width,height:860});
    await page.goto(route);
    await expect(button(page,'Generate')).toBeDisabled();
    await button(page,'Sage').click();
    await expect(button(page,'Sage')).toHaveAttribute('aria-pressed','true');
    await button(page,'Voice · Heart').click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('button',{name:/^Bella/}).click();
    await button(dialog,'Next').click();
    await expect(button(page,'Voice · Bella')).toBeVisible();
    await page.getByLabel('Voice animation').selectOption('lively');
    await button(page,'Video shape: Landscape').click();
    await button(page,/Portrait/).click();
    await page.getByLabel('Write what to say').fill('We planted a seed.\n\nBy May it had two leaves.');
    await screen(page,'script',width);
    await button(page,'Generate').click();
    await expect(page).toHaveURL(/#\/studio\/[^/?]+$/);
    await expect(page.locator('.ed-text').first()).toBeAttached();
    const id=page.url().split('/').pop();
    const first=await read(page);
    expect(first.aspect).toBe('9:16');
    expect(first.scenes).toHaveLength(2);
    expect(first.scenes.map(s=>s.script)).toEqual(['We planted a seed.','By May it had two leaves.']);
    for(const s of first.scenes)expect(s).toMatchObject({avatar:'illustrated-Sage',speaker:'Bella',movement:'lively',audio:null});
    await page.goto(route);
    await expect(page.getByLabel('Write what to say')).toHaveValue('');
    const recent=page.locator('.av-recent a').first();
    await expect(recent).toHaveAttribute('href','#/studio/'+id);
    await recent.click();
    await expect(page.locator('.ed-text').first()).toBeAttached();
    expect(await read(page)).toEqual(first);
  });
  test('reuse a permitted recording and keep a generated take after reload at '+width,async({page})=>{
    await open(page,width);
    await page.goto(route);
    await button(page,'Fern').click();
    await expect(button(page,'Fern')).toHaveAttribute('aria-pressed','true');
    await button(page,'Audio').click();
    await expect(openStudio(page)).toBeDisabled();
    await page.getByLabel('Saved recording').selectOption('words');
    await expect(page.getByLabel('Preview narration')).toBeVisible();
    await page.getByLabel('Optional caption text').fill('A recording for the orchard.');
    await screen(page,'audio',width);
    await openStudio(page).click();
    await expect(page.locator('.ed-text').first()).toBeAttached();
    expect((await read(page)).scenes[0]).toMatchObject({audio:'words',avatar:'illustrated-Fern',movement:'gentle'});
    await button(page,'Generate').click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.getByText(/Estimated cost: free/)).toBeVisible();
    await button(dialog,'Generate 1 scene').click();
    await expect(dialog.getByText('Up to date',{exact:true})).toBeVisible({timeout:20000});
    await expect.poll(async()=>(await read(page)).scenes[0].segments).toBe(1);
    await page.reload();
    await expect(page.locator('.ed-text').first()).toBeAttached();
    const {scenes}=await read(page);
    expect(scenes[0].segments).toBe(1);
    expect(scenes[0].duration).toBeCloseTo(5.485,1);
  });
}
test('corrupt audio and fresh uploads stay out of Studio until permission is recorded',async({page})=>{
  await page.goto(route);
  await button(page,'Audio').click();
  const file=page.getByLabel('Narration file');
  await file.setInputFiles({name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('bad')});
  await expect(page.getByRole('alert')).toContainText(/could not be read as audio/);
  await expect(openStudio(page)).toBeDisabled();
  await file.setInputFiles({name:'voice.wav',mimeType:'audio/wav',buffer:speech});
  await expect(page.getByLabel('Preview narration')).toBeVisible();
  await expect(openStudio(page)).toBeDisabled();
  await page.getByRole('radio',{name:/AI-generated/}).check();
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  await expect(openStudio(page)).toBeDisabled();
  await button(page,'Remove recording').click();
  await expect(page.getByLabel('Preview narration')).toHaveCount(0);
  await expect(openStudio(page)).toBeDisabled();
});
for(const what of ['recording','avatar'])test('revocation in another tab blocks the selected '+what,async({page})=>{
  await open(page,1440);
  await page.goto(route);
  await button(page,'Sage').click();
  await expect(button(page,'Sage')).toHaveAttribute('aria-pressed','true');
  await button(page,'Audio').click();
  await page.getByLabel('Saved recording').selectOption('words');
  await expect(openStudio(page)).toBeEnabled();
  await read(page,'withdraw-'+what);
  await openStudio(page).click();
  await expect(page.getByRole('alert')).toContainText(/permission changed/);
  await expect(page).toHaveURL(/#\/avatar$/);
});
