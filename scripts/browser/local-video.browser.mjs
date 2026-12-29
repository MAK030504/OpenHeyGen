import {readFile} from 'node:fs/promises';
import {button,expect,test} from './fixtures.mjs';

const source=new URL('../../docs/local-runs/postcard.mp4',import.meta.url);
const model='wan-t2v';
async function launch(page,respond,inspect={}){
  const origin='http://127.0.0.1:51891',posts=[];
  let installing=false;
  await page.addInitScript(origin=>{window.__OPEN_STUDIO__={origin,token:'demo-token',comfy:location.origin+'/__comfy'};},origin);
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  await page.route(origin+'/**',async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS') return route.fulfill({headers});
    if(req.url().endsWith('/status')){
      const active=installing;
      if(active){installing=false; Object.assign(inspect,{ready:true,installed:true,canInstall:false});}
      return route.fulfill({headers,json:{
      gpu:'test',memoryGB:24,vramGB:24,diskGB:40,comfy:true,providers:[],reason:'available',installing:active,progress:active?38:0,models:[],recommendation:null,
    }});}
    expect(req.headers().authorization).toBe('Bearer demo-token');
    expect(req.url()).toBe(origin+'/local-video');
    const post=req.postDataJSON();
    expect(post.model).toBe(model);
    posts.push(post);
    if(post.action==='install') installing=true;
    const json=post.action==='install'?{installing:true}:post.action==='inspect'?{ready:true,installed:true,model,name:'Wan',gb:10,license:'Apache-2.0',reason:'Ready',...inspect}:
      post.action==='submit'?{id:'job1'}:post.action==='cancel'?{}:await respond(post);
    await route.fulfill({headers,json});
  });
  await page.goto('./#/creative/video');
  return posts;
}

test('video begins with a free local option, and an unpaired phone makes no service requests',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('./#/creative/video');
  await expect(button(page,'Video models: Wan · Free')).toBeVisible();
  await page.getByLabel('Describe your shot').fill('A sailboat.');
  await expect(button(page,'Generate')).toBeDisabled();
  await expect(page.getByText(/Open the desktop studio/)).toBeVisible();
  await expect(page.getByRole('link',{name:'Try a narrated postcard in this browser'})).toHaveAttribute('href','#/workflows');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('restricted or uninstalled local model cannot start a job',async({page})=>{
  const posts=await launch(page,()=>{}, {license:'restricted'});
  await page.getByLabel('Describe your shot').fill('A sailboat.');
  await expect(page.getByText(/Update the local studio/)).toBeVisible();
  await expect(button(page,'Generate')).toBeDisabled();
  expect(posts.map(p=>p.action)).toEqual(['inspect']);
});
test('a local shot checks again before submitting and cancels only its own pending ticket',async({page})=>{
  const posts=await launch(page,()=>({state:'pending'}));
  await page.getByLabel('Describe your shot').fill('A sailboat.');
  await button(page,'4s').click();
  await button(page,'9:16').click();
  await button(page,'Generate').click();
  await expect(page.getByText(/Rendering on this device/)).toBeVisible();
  await button(page,'Stop').click();
  await expect.poll(()=>posts.at(-1)?.action).toBe('cancel');
  expect(posts.map(p=>p.action)).toEqual(['inspect','inspect','submit','status','cancel']);
  expect(posts[2]).toEqual({action:'submit',model,prompt:'A sailboat.',seed:42,ratio:'9:16',seconds:4});
  expect(posts.at(-1)).toEqual({model,action:'cancel',id:'job1'});
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('demo-token');
});
test('a hosted URL posing as a local video cannot trigger a fetch or a download',async({page})=>{
  await launch(page,()=>({state:'completed',video:'https://example.org/clip.mp4'}));
  await page.getByLabel('Describe your shot').fill('A sailboat.');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/playable video/);
  await expect(page.locator('.cr-local-video video')).toHaveCount(0);
});
test('a decoded clip checks shape and duration before download or reuse in Studio',async({page})=>{
  const sample=await readFile(source);
  await launch(page,()=>({state:'completed',video:'data:video/mp4;base64,'+sample.toString('base64')}));
  await page.getByLabel('Describe your shot').fill('A sailboat.');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/different length or shape/);
  await button(page,'5s').click();
  await button(page,'Generate').click();
  await expect(page.locator('.cr-local-video video')).toHaveJSProperty('videoWidth',1280);
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download video',exact:true}).click()]);
  expect((await readFile(await download.path())).equals(sample)).toBeTruthy();
  await button(page,'Edit as B-roll in Studio').click();
  await expect(page).toHaveURL(/#\/studio\//);
  await button(page,'Layers').click();
  await expect(button(page,'Select A sailboat.')).toBeVisible();
  await button(page,'Hide A sailboat.').click();
  await expect(button(page,'Show A sailboat.')).toBeVisible();
});

test('the install action is explicit, shows progress and rechecks without resubmitting',async({page})=>{
  const posts=await launch(page,()=>{}, {ready:false,installed:false,canInstall:true,reason:'Download the model to begin.'});
  const install=button(page,'Download video model · 10 GB');
  await expect(install).toBeVisible();
  expect(posts.map(p=>p.action)).toEqual(['inspect']);
  await install.click();
  await expect(page.getByRole('progressbar',{name:'Video download progress'})).toHaveJSProperty('value',38);
  await expect(page.getByText(/Ready on this device/)).toBeVisible();
  expect(posts.map(p=>p.action)).toEqual(['inspect','inspect','install','inspect']);
});
test('an uploaded reference never enters a job without explicit permission',async({page})=>{
  const posts=await launch(page,()=>{});
  await page.getByLabel('Describe your shot').fill('A sailboat.');
  await page.getByLabel('Video reference',{exact:true}).setInputFiles({name:'apple.png',mimeType:'image/png',buffer:await readFile(new URL('../../docs/local-runs/pixel.png',import.meta.url))});
  await expect(page.getByRole('checkbox',{name:/permission to animate/})).toBeVisible();
  await expect(button(page,'Generate')).toBeDisabled();
  expect(posts.map(p=>p.action)).toEqual(['inspect']);
  await button(page,'Remove reference').click();
  await expect(button(page,'Generate')).toBeEnabled();
});
