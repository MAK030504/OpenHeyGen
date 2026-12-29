import {button,createVideo,expect,test} from './fixtures.mjs';

async function solid(page,color){
  return page.evaluate(color=>{
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=256;
    const g=sheet.getContext('2d');
    g.fillStyle=color;
    g.fillRect(0,0,256,256);
    return sheet.toDataURL();
  },color);
}

async function localEditor(page){
  const origin='http://127.0.0.1:51891',name='Z-Image Turbo',posts=[];
  const red=await solid(page,'red');
  const blue=await solid(page,'blue');
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  await page.addInitScript(origin=>{window.__OPEN_STUDIO__={origin,token:'local-test',comfy:location.origin+'/__comfy'};},origin);
  await page.route(origin+'/**',async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS') return route.fulfill({headers});
    if(req.url().endsWith('/status')) return route.fulfill({headers,json:{
      gpu:'test',memoryGB:24,vramGB:24,diskGB:40,comfy:true,providers:[],reason:'available',installing:false,progress:0,models:[name],
      recommendation:{id:'z-image',name,gb:12.2,license:'Apache-2.0',url:'https://example.org',installed:true},
    }});
    expect(req.url()).toBe(origin+'/generate');
    const post=req.postDataJSON();
    posts.push(post);
    expect(post).toMatchObject({model:name,provider:'comfyui',prompt:'Blue square',strength:.5,image:expect.stringMatching(/^data:image\/png;base64,/)});
    return route.fulfill({headers,json:{image:blue}});
  });
  return {posts,reference:{name:'Red square.png',mimeType:'image/png',buffer:Buffer.from(red.split(',')[1],'base64')}};
}
const pixels=async image=>image.evaluate(async img=>{
  await img.decode();
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=256;
  const g=sheet.getContext('2d');
  g.drawImage(img,0,0);
  const at=n=>Array.from(g.getImageData(n,n,1,1).data);
  return [at(15),at(125),at(240)];
});
const red=[255,0,0,255],blue=[0,0,255,255];

for(const width of [1440,390]) test('reference editor keeps outside pixels, compares, undoes and saves at '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  const {reference,posts}=await localEditor(page);
  await page.goto('./#/creative/image');
  await expect(page.getByRole('link',{name:'Z-Image Turbo'})).toBeVisible();
  await button(page,'Edit a reference').click();
  const modal=page.getByRole('dialog');
  await modal.getByLabel('Reference image').setInputFiles(reference);
  await expect(modal.getByAltText('Reference picture')).toBeVisible();
  await modal.getByLabel('Edit only a region').check();
  await modal.getByLabel('Change strength').press('ArrowLeft');
  await modal.getByLabel('Describe the edited picture').fill('Blue square');
  await button(modal,'Apply edit').click();
  await expect(modal.getByAltText('Edited picture')).toBeVisible();
  expect(await pixels(modal.getByAltText('Edited picture'))).toEqual([red,blue,red]);
  expect(await pixels(modal.getByAltText('Original'))).toEqual([red,red,red]);
  await button(modal,'Before').click();
  await expect(modal.getByLabel('Compare original and edit')).toHaveValue('100');
  await button(modal,'After').click();
  await expect(modal.getByLabel('Compare original and edit')).toHaveValue('0');
  await button(modal,'Undo edit').click();
  expect(await pixels(modal.getByAltText('Reference picture'))).toEqual([red,red,red]);
  await button(modal,'Apply edit').click();
  await button(modal,'Save a new picture').click();
  await expect(page.locator('.cr-image figure img')).toBeVisible();
  expect(await pixels(page.locator('.cr-image figure img'))).toEqual([red,blue,red]);
  expect(posts.length).toEqual(2);
  expect(posts[1].image).toBe(posts[0].image);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test('Studio media selection edits an independent copy and retains the original',async({page})=>{
  const {reference}=await localEditor(page);
  await page.goto('./#/');
  await createVideo(page,'Picture editing test.');
  await button(page,'Media').click();
  await page.getByLabel('Upload pictures').setInputFiles(reference);
  await button(page,'Red square.png').click();
  await button(page,'Edit picture').click();
  const modal=page.getByRole('dialog');
  await modal.getByLabel('Change strength').press('ArrowLeft');
  await modal.getByLabel('Describe the edited picture').fill('Blue square');
  await button(modal,'Apply edit').click();
  await button(modal,'Save a new picture').click();
  await expect(button(page,'Red square.png · Edit')).toHaveAttribute('aria-pressed','true');
  expect(await pixels(button(page,'Red square.png').locator('img'))).toEqual([red,red,red]);
  expect(await pixels(button(page,'Red square.png · Edit').locator('img'))).toEqual([blue,blue,blue]);
  await button(page,'Use as background').click();
});
