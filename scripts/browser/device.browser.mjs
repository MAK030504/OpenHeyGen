import {button,expect,test} from './fixtures.mjs';

const recommended='sd_xl_base_1.0.safetensors';
async function launch(page,ready) {
  const calls=[];
  const origin='http://127.0.0.1:51891';
  await page.addInitScript(origin=>{window.__OPEN_STUDIO__={origin,token:'launcher-test',comfy:location.origin+'/__comfy'};},origin);
  await page.route(origin+'/**',async route=>{
    const req=route.request();
    const path=new URL(req.url()).pathname;
    if (req.method()==='OPTIONS') return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
    expect(req.headers().authorization).toBe('Bearer launcher-test');
    calls.push([path,req.postData()?req.postDataJSON():null]);
    const headers={'access-control-allow-origin':'*'};
    if (path==='/generate') return route.fulfill({headers,json:{image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}});
    return route.fulfill({headers,json:{
      gpu:'Example',memoryGB:24,vramGB:12,diskGB:40,comfy:true,providers:[],reason:'Available',installing:false,progress:0,
      models:ready?['Another_model.safetensors',recommended]:[],
      recommendation:{id:'sdxl',name:recommended,gb:6.9,license:'Example license',url:'https://example.org',installed:ready},
    }});
  });
  await page.goto('./#/settings?stage=image');
  await expect(page.getByText('Connected to this computer',{exact:true})).toBeVisible();
  return calls;
}
test('dynamic launcher address selects the recommendation, allows manual choices and supplies the chosen model for generation',async({page})=>{
  const calls=await launch(page,true);
  await expect(page.getByText('Using SDXL Base on your computer.')).toBeVisible();
  await button(page,'Choose a model').click();
  await button(page,'Another model').click();
  await expect(page.getByText('Using Another model on your computer.')).toBeVisible();
  await button(page,'Pick the best available model').click();
  await expect(page.getByText('SDXL Base selected for image creation.')).toBeVisible();
  expect(await page.evaluate(()=>JSON.stringify([sessionStorage,localStorage]))).not.toContain('launcher-test');
  await page.getByRole('link',{name:'Create an image',exact:true}).click();
  await page.getByLabel('Describe your image').fill('Blue sky');
  await button(page,'Generate').click();
  await expect(page.getByText(/Saved in Media/).first()).toBeVisible();
  expect(calls.map(([path])=>path)).toEqual(['/status','/status','/generate']);
  expect(calls[2][1]).toMatchObject({model:recommended,prompt:'Blue sky'});
});
test('phone with a connected computer cannot install a model without approval',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const calls=await launch(page,false);
  await button(page,'Pick the best available model').click();
  await expect(button(page,'Download model')).toBeDisabled();
  await expect(page.getByText(/No installed image model is ready/)).toBeVisible();
  expect(calls.map(([path])=>path)).toEqual(['/status','/status']);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});
test('a browser-only session exposes free workflows and keeps all technical setup under Advanced',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('./#/settings');
  await button(page,'Pick the best available model').click();
  await expect(page.getByText(/No local model is connected/)).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/safetensors|terminal|localhost|pairing token/i);
  await expect(page.getByRole('link',{name:'Download OpenHeyGen'})).toHaveAttribute('href',/releases\/latest$/);
  await button(page,'Advanced').click();
  await expect(page.locator('#stage-image')).toBeVisible();
  await button(page,'Close advanced settings').click();
  await page.getByRole('link',{name:'Writing',exact:true}).click();
  await page.getByText('Summarize your notes').click();
  await expect(page.getByLabel('Presentation notes')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});
