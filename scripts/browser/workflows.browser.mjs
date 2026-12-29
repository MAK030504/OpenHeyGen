import { button, expect, test } from './fixtures.mjs';

const step=(page,n)=>page.locator('.wf-steps > li').nth(n-1);
const add=async(page,value)=>{
  await page.getByLabel('Step type').selectOption(value);
  await button(page,'Add step').click();
};
const screenshot=async(page,name)=>{
  if(process.env.RECORD_WORKFLOW_SCREENS==='yes') {
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({type:'jpeg',quality:87,path:'docs/screens/'+name+'.jpg',fullPage:true});
  }
};

for(const width of [1440,390]) test('editor saves, links, reorders, repairs and reopens at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto('./#/apps');
  await page.locator('.ap-workflows').click();
  await expect(page.getByRole('heading',{name:'Workflows',level:1})).toBeVisible();
  await expect(page.locator('.wf-steps > li')).toHaveCount(4);
  await screenshot(page,'workflow-'+width);
  await button(page,'New workflow').click();
  await page.getByLabel('Workflow name').fill('A local shoot');
  await add(page,'image');
  await add(page,'edit');
  await add(page,'upscale');
  await add(page,'speech');
  await add(page,'video');
  await expect(step(page,5).getByLabel('Picture from').locator('option:checked')).toHaveText('3. Resize image');
  await step(page,5).getByLabel('Picture from').selectOption({label:'1. Generate image'});
  await step(page,4).getByLabel('English script').fill('A warm afternoon in the city.');
  await button(step(page,1),'Move down').click();
  await expect(step(page,1).getByRole('alert')).toContainText('Connect an earlier image');
  await expect(button(page,'Run workflow')).toBeDisabled();
  await button(step(page,2),'Move up').click();
  await expect(button(page,'Run workflow')).toBeEnabled();
  await button(step(page,3),'Duplicate step').click();
  await expect(step(page,6).getByLabel('Sound from').locator('option:checked')).toHaveText('5. Make speech');
  await button(step(page,4),'Remove step').click();
  await button(page,'Save workflow').click();
  await button(page,'Save a copy').click();
  await page.getByLabel('English script').fill('Changes in this copy.');
  await page.reload();
  await expect(page.getByLabel('Workflow name')).toHaveValue('A local shoot copy');
  await page.getByLabel('Saved workflows').selectOption({label:'A local shoot'});
  await expect(step(page,5).getByLabel('Picture from').locator('option:checked')).toHaveText('1. Generate image');
  await expect(step(page,5).getByLabel('Sound from').locator('option:checked')).toHaveText('4. Make speech');
  await expect(step(page,4).getByLabel('English script')).toHaveValue('A warm afternoon in the city.');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  page.once('dialog',dialog=>dialog.accept());
  await button(page,'Delete workflow').click();
  await expect(page.getByLabel('Workflow name')).toHaveValue('A local shoot copy');
});

test('runner composites offline cards, previews, downloads, persists and invalidates only affected results',async({page})=>{
  await page.goto('./#/workflows');
  await button(page,/Print a card/).click();
  await button(page,'Run workflow').click();
  await expect(page.getByText(/3 of 3 complete/)).toBeVisible({timeout:20000});
  const last=step(page,3);
  await expect(last.locator('img')).toHaveJSProperty('naturalWidth',1920);
  const [download]=await Promise.all([page.waitForEvent('download'),last.getByRole('link',{name:'Download image'}).click()]);
  expect(download.suggestedFilename()).toBe('Resize image.png');
  await page.reload();
  await expect(last.locator('img')).toHaveJSProperty('naturalWidth',1920);
  await step(page,2).getByLabel('Style').selectOption('Warm');
  await expect(page.getByText(/1 of 3 complete/)).toBeVisible();
  await expect(page.locator('.wf-output')).toHaveCount(1);
  await button(page,'Continue').click();
  await expect(page.getByText(/3 of 3 complete/)).toBeVisible({timeout:20000});
});

test('runner handles missing local image setup without sending a prompt elsewhere',async({page})=>{
  await page.goto('./#/workflows');
  await button(page,/Product spotlight/).click();
  await button(page,'Run workflow').click();
  await expect(step(page,1).getByRole('alert')).toContainText('Choose a free local image model');
  await expect(button(page,'Retry step 1')).toBeVisible();
});

test('runner stops, resumes, rejects corrupt output and retries only the failed step',async({page})=>{
  const origin='http://127.0.0.1:51891',model='Z-Image Turbo';
  const posts=[];
  await page.addInitScript(origin=>{window.__OPEN_STUDIO__={origin,token:'local-test',comfy:location.origin+'/__comfy'};},origin);
  let release;
  const wait=new Promise(resolve=>{release=resolve;});
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  await page.route(origin+'/**',async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS') return route.fulfill({headers});
    if(req.url().endsWith('/status')) return route.fulfill({headers,json:{
      gpu:'test',memoryGB:24,vramGB:24,diskGB:40,comfy:true,providers:[],reason:'available',installing:false,progress:0,models:[model],
      recommendation:{id:'z-image',name:model,gb:12.2,license:'Apache-2.0',url:'https://example.org',installed:true},
    }});
    expect(req.url()).toBe(origin+'/generate');
    const post=req.postDataJSON();
    posts.push(post);
    expect(post).toMatchObject({model,provider:'comfyui',strength:.55});
    if(posts.length===1) await wait;
    if(posts.length===2) return route.fulfill({headers,json:{image:'broken'}});
    return route.fulfill({headers,json:{image:post.image}});
  });
  await page.goto('./#/workflows');
  await button(page,'New workflow').click();
  await add(page,'title');
  await add(page,'edit');
  await add(page,'tone');
  await button(page,'Run workflow').click();
  await expect(step(page,2).getByRole('progressbar')).toBeVisible();
  await expect.poll(()=>posts.length).toBe(1);
  const original=await step(page,1).locator('img').getAttribute('src');
  await button(page,'Stop').click();
  release();
  await expect(step(page,2).getByText(/Stopped waiting/)).toBeVisible();
  await button(page,'Retry step 2').click();
  await expect(step(page,2).getByRole('alert')).toContainText('unsupported picture');
  await expect(step(page,1).locator('img')).toHaveAttribute('src',original);
  await page.reload();
  await button(page,'Retry step 2').click();
  await expect(page.getByText(/3 of 3 complete/)).toBeVisible();
  expect(posts).toHaveLength(3);
  expect(posts[1].image).toBe(posts[0].image);
  expect(posts[2].image).toBe(posts[0].image);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('data:image');
});
