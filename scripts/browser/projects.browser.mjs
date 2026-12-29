import {readFile} from 'node:fs/promises';
import {button,expect,test} from './fixtures.mjs';
import {open,read,speech} from './recorded-project.mjs';

const title='Orchard welcome', copy='Copy of '+title, folder='Field notes';
const project=(page,name)=>page.getByRole('link',{name:'Open '+name,exact:true});
const moveTo=(page,name)=>page.getByRole('dialog').getByRole('button',{name});
const menu=async(page,name,action)=>{
  const card=page.locator('.lc').filter({has:project(page,name)});
  await card.hover();
  await button(card,'More for '+name).click();
  await page.getByRole('menuitem',{name:action,exact:true}).click();
};
async function rename(page,field,name){
  await page.getByLabel(field,{exact:true}).fill(name);
  await button(page,'Save name').click();
  await expect(page.getByLabel(field,{exact:true})).toHaveCount(0);
}
async function screen(page,step,width){
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  if(process.env.RECORD_WORKSPACE==='yes'){
    await page.screenshot({path:'docs/screens/projects-'+step+'-'+width+'.jpg',quality:87,animations:'disabled'});
  }
}
async function download(page,name){
  const event=page.waitForEvent('download');
  await menu(page,name,'Export');
  const file=await event;
  expect(file.suggestedFilename()).toMatch(/\.json$/);
  const data=await readFile(await file.path()),backup=JSON.parse(data);
  expect(backup.format).toBe('talking-video-project');
  expect(backup.project.title).toBe(name);
  expect(backup.project.scenes[0].script).toBe(speech.text);
  expect(data.toString()).not.toMatch(/"folderId"|"trashedAt"|"consent"|"attestedAt"|"ownerId"|"apiKey"/);
  for(const [kind,file] of [['audio','speech.wav'],['image','pixel.png']]){
    const asset=backup.assets.find(a=>a.kind===kind);
    expect(Buffer.from(asset.data,'base64').equals(await read(file))).toBe(true);
  }
  return {name:file.suggestedFilename(),mimeType:'application/json',buffer:data};
}

for(const width of [1440,390])test('organize, back up and restore shared media at '+width,async({page})=>{
  await open(page,width);
  await page.goto('./#/projects');
  const original=page.locator('.lc').first();
  await original.hover();
  await button(original,/More for/).click();
  await page.getByRole('menuitem',{name:'Rename'}).click();
  await rename(page,'Project name',title);
  await button(page,'New folder').click();
  await rename(page,'Folder name',folder);
  await menu(page,title,'Duplicate');
  await expect(project(page,copy)).toBeVisible();
  await screen(page,'library',width);
  await button(page,'List view').click();
  await expect(button(page,'List view')).toHaveAttribute('aria-pressed','true');
  await page.reload();
  await expect(project(page,copy)).toBeVisible();
  await expect(button(page,'List view')).toHaveAttribute('aria-pressed','true');
  const folderRect=await page.getByRole('link',{name:folder,exact:true}).boundingBox();
  const icon=await page.locator('.pr-folder > svg').boundingBox();
  expect(folderRect.x-icon.x).toBeLessThan(58);
  await screen(page,'list',width);
  await menu(page,title,'Move');
  await moveTo(page,folder).click();
  await expect(project(page,title)).toHaveCount(0);
  const search=page.getByLabel('Search projects and folders');
  await search.fill('OrChArD');
  await expect(project(page,title)).toBeVisible();
  await menu(page,title,'Move');
  await expect(moveTo(page,/Field notes/)).toBeDisabled();
  await expect(moveTo(page,/in no folder/)).toBeEnabled();
  await screen(page,'move',width);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await search.fill('unmatched');
  await expect(page.getByText('No projects match')).toBeVisible();
  await search.clear();
  await button(page,'Grid view').click();
  await page.getByRole('link',{name:folder,exact:true}).click();
  await expect(project(page,title)).toBeVisible();
  const file=await download(page,title);
  await menu(page,title,'Move to trash');
  await expect(project(page,title)).toHaveCount(0);
  await page.getByRole('link',{name:'Open the trash'}).click();
  await expect(button(page,'Restore '+title)).toBeVisible();
  const thumbnail=page.locator('.pr-trash-name .pg-canvas');
  await expect(thumbnail).toBeVisible();
  expect(await thumbnail.evaluate(el=>{
    const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect();
    return a.x>=b.x && a.y>=b.y && a.right<=b.right && a.bottom<=b.bottom;
  })).toBe(true);
  await screen(page,'trash',width);
  const backup=page.waitForEvent('download');
  await button(page,'Download backup of '+title).click();
  const fromTrash=JSON.parse(await readFile(await (await backup).path(),'utf8'));
  expect(fromTrash.project).not.toHaveProperty('trashedAt');
  expect(fromTrash.assets).toEqual(JSON.parse(file.buffer).assets);
  await button(page,'Restore '+title).click();
  await expect(page.getByText('The trash is empty')).toBeVisible();
  await page.getByRole('link',{name:'Go to projects'}).click();
  await page.getByRole('link',{name:folder,exact:true}).click();
  await menu(page,title,'Move to trash');
  await expect(project(page,title)).toHaveCount(0);
  await page.getByRole('link',{name:'Open the trash'}).click();
  await button(page,'Delete '+title+' for ever').click();
  await button(page,'Delete for ever').click();
  await expect(page.getByText('The trash is empty')).toBeVisible();
  await page.getByRole('link',{name:'Go to projects'}).click();
  await page.reload();
  await download(page,copy);
  await page.getByRole('link',{name:folder,exact:true}).click();
  await expect(page.getByText('This folder is empty')).toBeVisible();
  await page.getByLabel('Import',{exact:true}).setInputFiles(file);
  await expect(project(page,title)).toBeVisible();
  await page.reload();
  await download(page,title);
  await project(page,title).click();
  await expect(button(page,'Play the recording')).toBeVisible();
});

test('moving a draft pauses stale editor saves and removal cannot silently restore it',async({page,context})=>{
  await open(page,1440);
  const other=await context.newPage();
  await other.goto(new URL('./#/projects',page.url()).href);
  const tab=other.locator('.lc').first();
  const name=(await button(tab,/More for/).getAttribute('aria-label')).slice('More for '.length);
  await button(other,'New folder').click();
  await rename(other,'Folder name',folder);
  await menu(other,name,'Move');
  await moveTo(other,folder).click();
  await expect(project(other,name)).toHaveCount(0);
  await page.bringToFront();
  await button(page,/Save now/).click();
  await button(page,'Load the other version').click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  await other.bringToFront();
  await other.getByRole('link',{name:folder,exact:true}).click();
  await menu(other,name,'Move to trash');
  await expect(project(other,name)).toHaveCount(0);
  await page.bringToFront();
  await button(page,/Save now/).click();
  await expect(button(page,'Keep this project')).toBeVisible();
  await other.goto(new URL('./#/trash',page.url()).href);
  await expect(button(other,'Restore '+name)).toBeVisible();
  await other.close();
});

async function expectCenteredIcon(control) {
  const box = await control.boundingBox();
  const icon = await control.locator('svg').boundingBox();
  expect(icon.x + icon.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
  expect(icon.y + icon.height / 2).toBeCloseTo(box.y + box.height / 2, 0);
}

test('folder actions keep their icons centered and return focus after renaming', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/projects');
  await button(page, 'New folder').click();
  const name = page.getByRole('textbox', { name: 'Folder name' });
  const original = 'Drafts for the next lesson';
  await name.fill(original);
  await name.press('Enter');

  const more = button(page, 'More for ' + original);
  await more.focus();
  await expect(more).toHaveCSS('opacity', '1');
  await expectCenteredIcon(more);
  const label = await page.getByRole('link', { name: original, exact: true }).boundingBox();
  expect(label.x + label.width).toBeLessThan((await more.boundingBox()).x);

  await more.press('Enter');
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(name).toBeFocused();
  await expectCenteredIcon(button(page, 'Save name'));
  await expectCenteredIcon(button(page, 'Cancel'));
  await name.fill('Lessons');
  await button(page, 'Save name').click();
  await expect(button(page, 'More for Lessons')).toBeFocused();
});
