import {readFile,writeFile} from 'node:fs/promises';
import {button,expect,test} from './fixtures.mjs';
import {open,speech} from './recorded-project.mjs';

const markup=`<div data-name="Signal" data-motion="move right 50% linear" style="left:6%;top:12%;width:14%;height:14%;background-color:#ff1515"></div>
<h1 data-name="Title" data-motion="fade in" style="left:7%;top:62%;width:85%;height:15%">Autumn light</h1>`;
async function download(page,name){
  const event=page.waitForEvent('download');
  await button(page,name).click();
  const file=await event;
  return readFile(await file.path());
}
async function see(page){
  const f=await page.locator('iframe[title="Isolated composition preview"]').elementHandle();
  if(!f)throw Error('Missing independent preview');
  const frame=await f.contentFrame();
  return frame;
}
for(const width of [1440,390])test('isolated HTML, editable layers and rendered fallback at '+width,async({page})=>{
  test.setTimeout(58000);
  await open(page,width);
  const phone=width===390;
  const show=async()=>{
    if(phone)await button(page,'Tools').click();
    await button(page,'AI Tools').click();
    await button(page,/^Motion compositions/).click();
    await expect(page.locator('.ed-composition iframe')).toBeVisible();
  };
  await show();
  const iframe=page.locator('.ed-composition iframe');
  await expect(iframe).toHaveAttribute('sandbox','');
  expect(await iframe.evaluate(frame=>frame.contentDocument===null)).toBe(true);
  await expect((await see(page)).getByText('Birds of the estuary')).toBeVisible();
  const edit=page.locator('summary').filter({hasText:'Edit HTML'});
  await edit.click();
  const input=page.getByRole('textbox',{name:'Composition markup'});
  for(const invalid of ['<script>document.title="should never run"</script>','<img src="https://example.invalid/a.png">','<p style="background-color:url(foo)">Example</p>']){
    await input.fill(invalid);
    await expect(iframe).toHaveCount(0);
    await expect(button(page,'Add to scene')).toHaveCount(0);
  }
  const chooser=page.waitForEvent('filechooser');
  await button(page,'Import HTML').click();
  await (await chooser).setFiles({name:'Sunrise.html',mimeType:'text/html',buffer:Buffer.from(markup)});
  await expect(iframe).toBeVisible();
  const name=page.getByLabel('Composition name');
  await expect(name).toHaveValue('Sunrise');
  await edit.click();
  const title=page.getByLabel('Layer 2 text');
  await title.fill('At the pier');
  await title.blur();
  await expect((await see(page)).getByText('At the pier')).toBeVisible();
  const shot=async step=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(process.env.RECORD_HTML==='yes')await page.screenshot({path:'docs/screens/composition-'+step+'-'+width+'.jpg',quality:90,animations:'disabled'});
  };
  await shot('preview');
  const poster=await download(page,'Save poster');
  expect(poster.toString('ascii',1,4)).toBe('PNG');
  expect([poster.readUInt32BE(16),poster.readUInt32BE(20)]).toEqual([1280,720]);
  const standalone=(await download(page,'Save animation')).toString();
  expect(standalone).toContain('At the pier');
  expect(standalone).toContain('@keyframes');
  expect(standalone).not.toMatch(/<script|https?:/);
  await button(page,'Add to scene').click();
  await expect(button(page,'Update composition')).toBeEnabled();
  await expect(page.locator('.ed-box[aria-label="Signal"]')).toHaveCount(1);
  await expect(page.locator('.ed-box[aria-label="Text: At the pier"]')).toHaveCount(1);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue('At the pier');
  await button(page,'Close AI Tools').click();
  if(phone)await button(page,'Script').click();
  await expect(button(page,'Play the recording')).toBeVisible();
  await show();
  await expect(title).toHaveValue('At the pier');
  await title.fill('Leaving the pier');
  await title.blur();
  page.once('dialog',d=>d.accept());
  await button(page,'Update composition').click();
  await expect(page.locator('.ed-box[aria-label="Text: Leaving the pier"]')).toHaveCount(1);
  await expect(page.locator('.ed-box[aria-label="Signal"]')).toHaveCount(1);
  await edit.click();
  await input.scrollIntoViewIfNeeded();
  await shot('html');
  const source=(await download(page,'Save source')).toString();
  expect(source).toContain('Leaving the pier');
  expect(source).toContain('move right 50% linear');
  page.once('dialog',d=>d.accept());
  await button(page,'Unlink layers').click();
  await expect(page.locator('.ed-box[aria-label="Signal"]')).toHaveCount(1);
  if(phone)return;
  const dialog=page.getByRole('dialog');
  await button(page,'Generate').click();
  await button(dialog,'Generate 1 scene').click();
  await expect(button(dialog,'Export video')).toBeEnabled({timeout:18000});
  if(await button(dialog,'WebM').count())await button(dialog,'WebM').click();
  await button(dialog,'Export video').click();
  await expect(button(dialog,'Download')).toBeVisible({timeout:20000});
  const event=page.waitForEvent('download');
  await button(dialog,'Download').click();
  const bytes=await readFile(await (await event).path());
  const positions=await page.evaluate(async({data,duration})=>{
    const el=document.createElement('video'),ctx=document.createElement('canvas');
    ctx.width=320;ctx.height=180;
    const g=ctx.getContext('2d',{willReadFrequently:true});
    el.muted=true;
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'video/webm'}));
    await new Promise((done,reject)=>{el.onloadeddata=done;el.onerror=reject;el.src=url;});
    const positions=[];
    for(const time of [.1,.5,.9]){
      await new Promise(done=>{el.onseeked=done;el.currentTime=duration*time;});
      g.drawImage(el,0,0,320,180);
      const line=g.getImageData(0,30,320,1).data;
      const red=[];
      for(let i=0;i<320;i++)if(line[i*4]>210&&line[i*4+1]<60)red.push(i);
      positions.push(red.reduce((sum,n)=>sum+n,0)/red.length/320);
    }
    URL.revokeObjectURL(url);
    return positions;
  },{data:bytes.toString('base64'),duration:speech.duration});
  for(const [i,x]of positions.entries())expect(Math.abs(x-[.18,.38,.58][i])).toBeLessThan(.035);
  if(process.env.RECORD_HTML==='yes')await writeFile('docs/local-runs/composition.json',JSON.stringify({bytes:bytes.length,positions,posterBytes:poster.length},null,2)+'\n');
});
