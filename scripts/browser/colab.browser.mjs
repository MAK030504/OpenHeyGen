import {execFile} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {promisify} from 'node:util';
import {sourceClip} from './marker-video.mjs';
import {button,expect,test} from './fixtures.mjs';

async function open(page){
  await button(page,'Use Google Colab').first().click();
  const dialog=page.getByRole('dialog',{name:'Google Colab'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Z-Image Turbo/)).toBeHidden();
  return dialog;
}
async function shot(page,name,width){
  const dialog=page.getByRole('dialog',{name:'Google Colab'});
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  if(process.env.RECORD_COLAB==='yes')await page.screenshot({path:'docs/screens/colab-'+name+'-'+width+'.jpg',quality:89,animations:'disabled'});
}
async function pick(page,dialog,source){
  const event=page.waitForEvent('filechooser');
  await button(dialog,'Import Colab result').click();
  await (await event).setFiles(source);
}
async function checkDownload(page,dialog,title,name){
  const event=page.waitForEvent('download');
  await dialog.getByRole('link',{name:title,exact:true}).click();
  const file=await event;
  expect(file.suggestedFilename()).toBe(name);
  expect((await readFile(await file.path())).equals(await readFile('runtime/'+name))).toBe(true);
}
async function studio(page){
  await expect(page).toHaveURL(/#\/studio\/[^/?]+$/);
  await expect(page.locator('.ed-text').first()).toBeAttached();
  await page.reload();
  await expect(page.locator('.ed-text').first()).toBeAttached();
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('ov-studio');
    q.onerror=()=>reject(q.error);
    q.onsuccess=()=>{
      const db=q.result;
      const tx=db.transaction(['projects','assets']);
      tx.onerror=()=>reject(tx.error);
      tx.oncomplete=()=>db.close();
      const req=tx.objectStore('projects').get(location.hash.split('/').pop());
      req.onsuccess=()=>{
        const project=req.result,s=project.scenes[0];
        const asset=tx.objectStore('assets').getAll();
        asset.onsuccess=()=>resolve({id:project.id,background:s.background,clip:s.elements.find(e=>e.clipAssetId),
          assets:asset.result.map(a=>({id:a.id,kind:a.kind,bytes:a.blob.size}))});
      };
    };
  }));
}

for(const width of [1440,390])test('Colab handoff through the packaged notebook download cell and Studio at '+width,async({page},info)=>{
  test.setTimeout(54000);
  const folder=info.outputPath('recorded');
  const python=process.platform==='win32'?'python':'python3';
  await promisify(execFile)(python,['-B','scripts/colab-handoff.py',folder]);
  const picture=folder+'/picture.png',video=folder+'/film.mp4';
  await page.setViewportSize({width,height:860});
  await page.goto('./#/settings?stage=image');
  const setup=await open(page);
  await shot(page,'choices',width);
  await button(setup,'Make a picture or clip').click();
  await expect(setup.getByText(/Free access varies/)).toBeVisible();
  await expect(setup.getByRole('link',{name:'Open Colab'})).toHaveAttribute('href','https://colab.research.google.com/');
  await expect(setup.getByText(/Z-Image Turbo/)).toBeHidden();
  await shot(page,'notebook',width);
  await checkDownload(page,setup,'Download notebook','Studio-Colab.ipynb');
  await setup.locator('summary').click();
  await expect(setup.getByText(/Z-Image Turbo/)).toBeVisible();
  await checkDownload(page,setup,'Credits','NOTICE-colab.txt');
  await checkDownload(page,setup,'Notebook licence','LICENSE-colab.txt');
  await page.goto('./#/creative/image');
  const images=await open(page);
  await pick(page,images,picture);
  await expect(images.getByAltText('Background preview')).toBeVisible();
  const action=button(images,'Open in a new video');
  await expect(action).toBeEnabled();
  await pick(page,images,{name:'broken.png',mimeType:'image/png',buffer:Buffer.from('broken')});
  await expect(images.getByText(/may be damaged/)).toBeVisible();
  await expect(action).toHaveCount(0);
  await pick(page,images,{name:'archive.txt',mimeType:'text/plain',buffer:Buffer.from('wrong file')});
  await expect(images.getByText(/Unsupported file type/)).toBeVisible();
  if(width===1440){
    for(const ext of ['jpeg','webp']){
      const data=await page.evaluate(ext=>{
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=64;
        canvas.getContext('2d').fillRect(0,0,64,64);
        return canvas.toDataURL('image/'+ext).split(',')[1];
      },ext);
      await pick(page,images,{name:'image.'+ext,mimeType:'image/'+ext,buffer:Buffer.from(data,'base64')});
      await expect(action).toBeEnabled();
      await expect.poll(()=>images.locator('img').evaluate(img=>img.naturalWidth)).toBe(64);
    }
    await pick(page,images,{name:'oversized.png',mimeType:'image/png',buffer:Buffer.alloc(20*1024*1024+1)});
    await expect(images.getByText(/Choose a picture under 20 MB/)).toBeVisible();
    await expect(action).toHaveCount(0);
  }
  await pick(page,images,picture);
  await expect(action).toBeEnabled();
  await shot(page,'picture',width);
  await action.click();
  const first=await studio(page);
  expect(first.background.kind).toEqual('image');
  expect(first.assets.some(a=>a.kind==='image'&&a.id===first.background.assetId&&a.bytes>1000)).toBe(true);
  if(width===390)await button(page,'Tools').click();
  await button(page,'Media').click();
  const media=await open(page);
  await pick(page,media,{name:'broken.mp4',mimeType:'video/mp4',buffer:Buffer.from('broken')});
  await expect(media.getByText('This video cannot be decoded. Try MP4 or WebM.')).toBeVisible();
  await expect(button(media,'Add clip to scene')).toHaveCount(0);
  if(width===1440){
    await pick(page,media,await sourceClip(page));
    await expect(button(media,'Add clip to scene')).toBeEnabled();
    await expect.poll(()=>media.locator('video').evaluate(el=>el.videoWidth)).toBe(256);
    const bytes=await readFile(video);
    expect(bytes.toString('ascii',4,8)).toBe('ftyp');
    bytes.write('qt  ',8);
    await pick(page,media,{name:'film.mov',mimeType:'video/quicktime',buffer:bytes});
    await expect(button(media,'Add clip to scene')).toBeEnabled();
    await expect.poll(()=>media.locator('video').evaluate(el=>el.videoWidth)).toBe(1280);
  }
  await pick(page,media,video);
  await expect(button(media,'Add clip to scene')).toBeEnabled();
  await expect.poll(()=>media.locator('video').evaluate(el=>el.readyState)).toBeGreaterThanOrEqual(2);
  await shot(page,'video',width);
  await button(media,'Add clip to scene').click();
  await expect(media).toHaveCount(0);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  const updated=await studio(page);
  expect(updated.id).toBe(first.id);
  expect(updated.background).toEqual(first.background);
  expect(updated.clip.video.volume).toBe(0);
  expect(updated.clip.video.durationSec).toBeGreaterThan(4);
  expect(updated.assets.some(a=>a.id===updated.clip.clipAssetId&&a.kind==='video'&&a.bytes>300000)).toBe(true);
  await page.goto('./#/creative/video');
  const clips=await open(page);
  await pick(page,clips,video);
  await button(clips,'Open in a new video').click();
  const another=await studio(page);
  expect(another.id).not.toBe(first.id);
  expect(another.clip.video).toEqual(updated.clip.video);
});
