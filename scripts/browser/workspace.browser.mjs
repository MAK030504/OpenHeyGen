import {button,expect,test} from './fixtures.mjs';
import {readFile} from 'node:fs/promises';

const localImage=await readFile(new URL('../../docs/local-runs/pixel.png',import.meta.url));
const widths=[1440,390];
const screenshot=async(page,title,width)=>{
  if(process.env.RECORD_WORKSPACE==='yes'){
    await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
    await page.screenshot({path:'docs/screens/'+title+'-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
  }
};
const screen=async(page,width)=>{
  await page.setViewportSize({width,height:860});
  await page.goto('./#/home');
  await expect(page.getByRole('region',{name:'Recent creations'})).toBeVisible();
};
const openComposer=async(page,width)=>{
  if(width===390) await page.getByText('Write a script or brief',{exact:true}).click();
  await expect(page.locator('.hm-box')).toBeVisible();
};
async function seed(page){
  // A fictional local fixture exercises the account-free pickers without collecting a portrait or recording.
  await page.evaluate(async data=>{
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('ov-studio');
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
    const now=Date.now();
    const tx=db.transaction(['avatars','assets','brandKits'],'readwrite');
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    tx.objectStore('assets').put({id:'fruit',createdAt:now,kind:'image',name:'Our original apple',blob:new Blob([bytes],{type:'image/png'})});
    tx.objectStore('avatars').put({id:'sample',createdAt:now,photoAssetId:'fruit',name:'Fruit speaker',consent:{basis:'synthetic',attestedAt:now},
      voice:{name:'Heart',providerId:'browser-voice',voiceId:'af_heart',speed:1,volume:1}});
    tx.objectStore('brandKits').put({id:'local-brand',createdAt:now,name:'Orchard',colors:['#3a733c','#e9a04b','#c5e063'],logoAssetId:null});
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
    db.close();
  },localImage.toString('base64'));
  await page.reload();
  await expect(page.getByRole('region',{name:'Recent creations'})).toBeVisible();
}

for(const width of widths) test('home chooses avatar, voice and brand, saves files and reopens recent work at '+width,async({page})=>{
  await screen(page,width);
  if(width===1440){
    await expect(page.locator('.hm-steps')).toContainText('Create your free Avatar');
    await expect(page.locator('.hm-box')).toBeVisible();
  }else{
    const order=await page.evaluate(()=>['.hm-two','.hm-recent','.hm-ideas'].map(s=>document.querySelector(s).getBoundingClientRect().y));
    expect(order[0]).toBeLessThan(order[1]);expect(order[1]).toBeLessThan(order[2]);
    await expect(page.getByRole('link',{name:'Create Avatar'})).toBeVisible();
  }
  await screenshot(page,'home-fresh',width);
  await seed(page);
  await openComposer(page,width);
  await button(page,'Avatar: Fruit speaker').click();
  await button(page,'No avatar').click();
  await button(page,'Avatar: none').click();
  await button(page,'Fruit speaker').click();
  await button(page,'Voice: Heart').click();
  await button(page,/^Bella/).click();
  await button(page,'Add').click();
  await button(page,'Brand system').click();
  await button(page,'Orchard').click();
  await button(page,'Video shape: Landscape').click();
  await button(page,'Portrait 9:16').click();
  await button(page,'Mode: agent').click();
  await button(page,/^Script.*Spoken/).click();
  await page.getByRole('textbox',{name:'Your script'}).fill('The first harvest.');
  await page.reload();
  await openComposer(page,width);
  await expect(button(page,'Brand system: Orchard')).toBeVisible();
  await expect(button(page,'Voice: Bella')).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Your script'})).toHaveValue('The first harvest.');
  await page.getByLabel('Attach pictures and documents').setInputFiles([
    {name:'apple.png',mimeType:'image/png',buffer:localImage},
    {name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('The next scene.')},
  ]);
  await expect(page.getByLabel('Attached files').getByRole('listitem')).toHaveCount(2);
  await screenshot(page,'home-ready',width);
  await button(page,'Start video').click();
  await expect(page).toHaveURL(/#\/studio\//);
  const id=page.url().split('/').at(-1);
  const project=await page.evaluate(id=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onsuccess=()=>{
      const db=open.result;
      const req=db.transaction('projects').objectStore('projects').get(id);
      req.onsuccess=()=>{resolve(req.result);db.close();}; req.onerror=()=>reject(req.error);
    };
  }),id);
  expect(project).toMatchObject({aspect:'9:16',brandKitId:'local-brand',scenes:[
    {avatarId:'sample',voice:{voiceId:'af_bella'},script:'The first harvest.'},
    {avatarId:'sample',voice:{voiceId:'af_bella'},script:'The next scene.'},
  ]});
  expect(JSON.stringify(project)).toContain('image');
  await screen(page,width);
  if(width===1440) await expect(page.locator('.hm-start')).toBeVisible();
  const recent=page.getByRole('region',{name:'Recent creations'});
  const work=recent.locator('a[href="#/studio/'+id+'"]').first();
  await expect(work).toBeVisible();
  if(width===1440){
    const order=await page.evaluate(()=>['.hm-box','.hm-grid','.hm-recent'].map(s=>document.querySelector(s).getBoundingClientRect().y));
    expect(order[0]).toBeLessThan(order[1]);expect(order[1]).toBeLessThan(order[2]);
    await expect(page.locator('.sh-panel .sh-recent')).toHaveCount(1);
    await expect(page.locator('.sh-panel .sh-quick')).toHaveCount(0);
    expect(await page.locator('.hm-grid').evaluate(el=>el.clientWidth)).toBe(912);
  }
  await screenshot(page,'home-returning',width);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await button(recent,'Exports').click();
  await expect(recent.getByText(/exported videos will appear/)).toBeVisible();
  await button(recent,'Projects').click();
  if(width===1440){
    const search=recent.getByLabel('Find a recent creation');
    await search.fill('nonexistent');
    await expect(recent.getByText('No matching creations.')).toBeVisible();
    await search.fill('harvest');
  }
  await work.click();
  await expect(page).toHaveURL(new RegExp('#/studio/'+id));
});

test('home agent uses the local attachment handoff without putting the brief in the URL',async({page})=>{
  await screen(page,1440);
  await page.getByLabel('Describe the video',{exact:true}).fill('Show the orchard.');
  await page.getByLabel('Attach pictures and documents').setInputFiles({name:'apple.png',mimeType:'image/png',buffer:localImage});
  await expect(page.getByLabel('Attached files')).toContainText('apple.png');
  await button(page,'Send to the agent').click();
  await expect(page).toHaveURL(/#\/agent$/);
  await expect(page.locator('.ag-card textarea').first()).toHaveValue('Show the orchard.');
  await expect(page.getByLabel('Attached files')).toContainText('apple.png');
});

for (const explicit of [false,true]) test('file-only import respects '+(explicit?'an explicit Agent selection':'the default direct Studio route'),async({page})=>{
  await screen(page,1440);
  if(explicit){
    await button(page,'Mode: agent').click();
    await button(page,/^Agent.*Plans/).click();
  }
  await page.getByLabel('Attach pictures and documents').setInputFiles([
    {name:'apple.png',mimeType:'image/png',buffer:localImage},
    {name:'script.md',mimeType:'text/markdown',buffer:Buffer.from('The harvest.\n\nReady to share.')},
  ]);
  await expect(page.getByLabel('Attached files').getByRole('listitem')).toHaveCount(2);
  if (explicit){
    await button(page,'Send to the agent').click();
    await expect(page).toHaveURL(/#\/agent$/);
    await expect(page.getByLabel('Attached files')).toContainText('script.md');
    await expect(page.getByLabel('Attached files')).toContainText('apple.png');
  } else {
    await expect(button(page,'Mode: script')).toBeVisible();
    await button(page,'Start video').click();
    await expect(page).toHaveURL(/#\/studio\//);
    await expect(page.locator('textarea.ed-text').first()).toHaveValue('The harvest.');
  }
});
