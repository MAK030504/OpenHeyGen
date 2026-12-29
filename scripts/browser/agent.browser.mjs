import {button,expect,test} from './fixtures.mjs';
import {readFile} from 'node:fs/promises';
const apple=await readFile(new URL('../../docs/local-runs/pixel.png',import.meta.url));
const clip=await readFile(new URL('../../docs/local-runs/postcard.mp4',import.meta.url));
const start=async(page,width)=>{
  await page.setViewportSize({width,height:860});
  await page.goto('./#/agent');
  await expect(page.getByLabel('Your idea or script')).toBeVisible();
};
const screen=async(page,width,title)=>{
  if(process.env.RECORD_WORKSPACE!=='yes') return;
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.loading!=='lazy').map(i=>i.decode().catch(()=>{})));});
  await page.screenshot({path:'docs/screens/agent-'+title+'-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
};
const stored=(page,collection)=>page.evaluate(name=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('ov-studio');
  open.onsuccess=()=>{
    const db=open.result;
    const req=db.transaction(name).objectStore(name).getAll();
    req.onsuccess=()=>{resolve(req.result);db.close();}; req.onerror=()=>reject(req.error);
  };
}),collection);
for (const width of [1440,390]) {
  test('agent saves files and a revised storyboard independently of the Studio handoff at '+width,async({page})=>{
    await start(page,width);
    await expect(page.getByLabel('Your idea or script')).toBeInViewport();
    await screen(page,width,'start');
    await button(page,'Instructions').click();
    await page.getByRole('textbox',{name:'Writing instructions'}).fill('For a school visit.');
    await button(page,'Save instructions').click();
    await page.getByLabel('Your idea or script').fill('Pick the ripe apples.');
    await page.getByLabel('Attach pictures and documents').setInputFiles([
      {name:'apple.png',mimeType:'image/png',buffer:apple},
      {name:'guide.md',mimeType:'text/markdown',buffer:Buffer.from('Put them in the basket.')},
    ]);
    await expect(page.getByLabel('Attached files').getByRole('listitem')).toHaveCount(2);
    await button(page,'Generate video').click();
    const scene=i=>page.getByLabel('Script of scene '+i,{exact:true});
    await expect(scene(2)).toHaveValue('Put them in the basket.');
    await button(page,'Move scene 2 up').click();
    await expect(scene(1)).toHaveValue('Put them in the basket.');
    await button(page,'Undo scene change').click();
    await expect(scene(1)).toHaveValue('Pick the ripe apples.');
    await scene(2).fill('Fill the basket.');
    await page.getByLabel('Title',{exact:true}).fill('Orchard guide');
    await button(page,'Save draft').click();
    await expect.poll(async()=>(await stored(page,'storyboards')).length).toBe(1);
    await scene(1).fill('An unsaved edit.');
    await page.reload();
    await expect(scene(1)).toHaveValue('An unsaved edit.');
    await expect(page.locator('.ag-below')).toContainText('Only the text was restored');
    await button(page,'Saved drafts').click();
    await button(page,'Open draft Orchard guide').click();
    await expect(page.getByLabel('Attached files')).toContainText('apple.png');
    await expect(page.getByLabel('Attached files')).toContainText('guide.md');
    await button(page,'Edit instructions').click();
    await expect(page.getByRole('textbox',{name:'Writing instructions'})).toHaveValue('For a school visit.');
    await page.keyboard.press('Escape');
    await expect(scene(1)).toHaveValue('Pick the ripe apples.');
    await expect(scene(2)).toHaveValue('Fill the basket.');
    await page.locator('.ag-plan').evaluate(el=>el.scrollIntoView({block:'start'}));
    await screen(page,width,'board');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await button(page,'Open in the studio').click();
    await expect(page.locator('textarea.ed-text').first()).toHaveValue('Pick the ripe apples.');
    const [project]=await stored(page,'projects');
    expect(project.title).toBe('Orchard guide');
    expect(project.scenes[0].background.kind).toBe('image');
    await start(page,width);
    await button(page,'Saved drafts').click();
    await button(page,'Open draft Orchard guide').click();
    await scene(1).fill('Another version.');
    await button(page,'Open in the studio').click();
    await expect(page.locator('textarea.ed-text').first()).toHaveValue('Another version.');
    const versions=await stored(page,'projects');
    expect(versions).toHaveLength(2);
    expect(versions.find(p=>p.id===project.id).scenes[0].script).toBe('Pick the ripe apples.');
    await start(page,width);
    await button(page,'Saved drafts').click();
    page.once('dialog',dialog=>dialog.accept());
    await button(page,'Delete draft Orchard guide').click();
    await expect(page.getByText('No saved drafts yet.')).toBeVisible();
    expect(await stored(page,'projects')).toHaveLength(2);
  });
}

test('chat preserves the audience and local scene edits, and a new chat clears prior context',async({page})=>{
  await start(page,1440);
  await button(page,'Way of working: Auto-pilot').click();
  await button(page,/^Chat.*Talk it through/).click();
  const input=page.getByLabel('Your idea or script');
  const send=async text=>{await input.fill(text);await button(page,'Send message').click();};
  await send('Learn to draw an apple.');
  await expect(page.locator('.ag-chat')).toContainText('Who will watch');
  await send('School clubs');
  await send('Scene 1: Begin with a round outline.');
  await expect(page.getByLabel('Script of scene 1')).toHaveValue('Begin with a round outline.');
  await button(page,'Save draft').click();
  await expect.poll(async()=>(await stored(page,'storyboards')).length).toBe(1);
  await button(page,'New chat').click();
  await expect(page.locator('.ag-chat')).not.toContainText('School clubs');
  await expect(page.locator('.ag-plan')).toHaveCount(0);
  await button(page,'Saved drafts').click();
  await button(page,/^Open draft Learn to draw/).click();
  await expect(page.locator('.ag-chat')).toContainText('School clubs');
  await expect(page.getByLabel('Script of scene 1')).toHaveValue('Begin with a round outline.');
});

test('agent reads six local reference frames and applies the observed color and aspect',async({page})=>{
  await start(page,390);
  await button(page,'Add inspiration and set the style').click();
  await page.locator('[data-part="Recreate"]').click();
  await page.locator('.ag-inside input[type="file"]').setInputFiles({name:'reference.mp4',mimeType:'video/mp4',buffer:clip});
  const result=page.locator('.ag-inside p').filter({hasText:'Applied'});
  await expect(result).toContainText(/Applied 16:9 · 5s · #[a-f0-9]{6}/,{timeout:12000});
  const color=(await result.innerText()).match(/#[a-f0-9]{6}/)[0];
  await page.getByLabel('Your idea or script').fill('A sunny orchard.');
  await button(page,'Generate video').click();
  await button(page,'Open in the studio').click();
  await expect(page.locator('textarea.ed-text').first()).toHaveValue('A sunny orchard.');
  const [project]=await stored(page,'projects');
  expect(project.aspect).toBe('16:9');
  expect(project.scenes[0].background).toEqual({kind:'color',color});
  expect(await stored(page,'assets')).toHaveLength(0);
});
