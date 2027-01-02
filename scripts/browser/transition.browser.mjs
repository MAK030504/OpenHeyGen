import {button,createVideo,expect,test} from './fixtures.mjs';
import {sourceClip} from './marker-video.mjs';

// The color in the middle of the left and of the right half of a canvas or video.
const sides=(page,selector)=>page.locator(selector).evaluate(source=>{
  const canvas=document.createElement('canvas');
  canvas.width=source.videoWidth||source.width;canvas.height=source.videoHeight||source.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0);
  return [.25,.75].map(x=>[...ctx.getImageData(canvas.width*x,canvas.height*.3,1,1).data.slice(0,3)]);
});
// A phone shows the script first. The scenes are under the canvas.
const showCanvas=async(page,width)=>{if(width<600)await button(page,'Canvas').click();};
// Looks at every painted frame for one with the first color at the left and the second at the right.
const watch=(page,left,right)=>page.evaluate(([left,right])=>{
  window.seen=false;
  const near=(p,c)=>c.every((v,i)=>Math.abs(p[i]-v)<50);
  const look=()=>{
    const c=document.querySelector('canvas[aria-label^="Scene"]'),ctx=c.getContext('2d');
    const [l,r]=[.1,.9].map(x=>ctx.getImageData(c.width*x,c.height*.3,1,1).data);
    if(near(l,left)&&near(r,right))window.seen=true;else requestAnimationFrame(look);
  };
  look();
},[left,right]);
// Two silent scenes, red and then blue.
async function twoScenes(page,width){
  await page.setViewportSize({width,height:860});
  await page.goto('./');
  await createVideo(page,'The first scene.');
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('projects','readwrite'),all=tx.objectStore('projects');
      tx.oncomplete=()=>{db.close();resolve();};
      const request=all.get(location.hash.split('/').pop());
      request.onsuccess=()=>{
        const p=request.result,first=p.scenes[0];
        const scene=(id,color)=>({...first,id,script:'',avatarId:null,voice:null,silentDurationSec:3,background:{kind:'color',color}});
        p.scenes=[scene('red','#e01010'),scene('blue','#1030e0')];
        all.put(p);
      };
    };
  }));
  await page.reload();
  await showCanvas(page,width);
  await expect(button(page,/^Transition into scene 2/)).toBeVisible();
}

for(const width of [1440,390])test('a transition is chosen, kept and undone at '+width,async({page})=>{
  await twoScenes(page,width);
  await expect(button(page,/^Transition into scene 1/)).toHaveCount(0);
  await button(page,'Transition into scene 2: None').press('Enter');
  const panel=page.getByRole('dialog',{name:/^Transition into scene 2/});
  await button(panel,'Wipe').click();
  await panel.getByRole('slider',{name:'Length'}).fill('2000');
  await expect(panel.getByText(/so this takes 1.5 s/)).toBeVisible();
  // The panel grew when a kind was chosen. All of it stays on the screen.
  const box=await panel.boundingBox();
  expect(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=860).toBe(true);
  await page.keyboard.press('Escape');
  await button(page,'Transition into scene 2: Wipe').waitFor();
  // Editing the second scene never shows the first one over it.
  await page.locator('[data-scene-id="blue"]').click();
  await expect.poll(async()=>(await sides(page,'canvas[aria-label="Scene 2"]'))[1][2]).toBeGreaterThan(180);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  await page.reload();
  await showCanvas(page,width);
  const again=button(page,'Transition into scene 2: Wipe');
  await again.click();
  await button(page.getByRole('dialog',{name:/^Transition into scene 2/}),'None').click();
  await page.keyboard.press('Escape');
  await button(page,/^Undo/).first().click();
  await expect(again).toBeVisible();
});

test('the preview and the exported video wipe from red to blue',async({page})=>{
  test.setTimeout(60000);
  await twoScenes(page,1440);
  await button(page,'Transition into scene 2: None').click();
  const panel=page.getByRole('dialog',{name:/^Transition into scene 2/});
  await button(panel,'Wipe').click();
  await panel.getByRole('slider',{name:'Length'}).fill('1500');
  await watch(page,[16,48,224],[224,16,16]);
  await button(panel,'Play it').click();
  await expect.poll(()=>page.evaluate(()=>window.seen),{timeout:10000}).toBe(true);
  const pause=button(page,'Pause');
  if(await pause.isVisible())await pause.click();

  await button(page,'Generate').click();
  const dialog=page.getByRole('dialog',{name:/export|generate|ready/i});
  await button(dialog,'Export video').click();
  await expect(button(dialog,'Download')).toBeVisible({timeout:30000});
  await button(dialog,'Close').click();
  await page.goto('./#/videos');
  await page.locator('a[href^="#/watch/"]').first().click();
  const player=page.locator('.wa-player video');
  await expect.poll(()=>player.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
  const at=async time=>{
    await player.evaluate((v,time)=>new Promise(done=>{v.onseeked=done;v.currentTime=time;}),time);
    return (await sides(page,'.wa-player video')).map(([r,,b])=>r>b?'red':'blue').join();
  };
  expect([await at(2.5),await at(3.75),await at(5)]).toEqual(['red,red','blue,red','blue,blue']);
  expect(await player.evaluate(v=>v.duration)).toBeCloseTo(6,0);
});

// The first scene ends on a frame of a clip: green until 1.1 seconds, then blue, then red.
test('the last frame of a clip is pushed out by the next scene, in the preview and the export',async({page})=>{
  test.setTimeout(60000);
  await twoScenes(page,1440);
  await button(page,'Media').click();
  await page.getByLabel('Upload video',{exact:true}).setInputFiles(await sourceClip(page));
  const box=page.locator('.ed-box[aria-label="Markers.webm"]');
  await expect(box).toHaveCount(1);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  // Fill the frame with the clip and stop it at its blue part. The next scene is yellow.
  await page.evaluate(()=>new Promise(resolve=>{
    const open=indexedDB.open('ov-studio');
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('projects','readwrite'),all=tx.objectStore('projects');
      tx.oncomplete=()=>{db.close();resolve();};
      const request=all.get(location.hash.split('/').pop());
      request.onsuccess=()=>{
        const p=request.result,clip=p.scenes[0].elements[0];
        Object.assign(clip,{x:0,y:0,w:1,h:1});
        Object.assign(clip.video,{inSec:.8,outSec:1.45,fit:'fill',loop:false});
        p.scenes[1].background.color='#e0e010';
        p.scenes[1].transition={kind:'push',ms:1500};
        all.put(p);
      };
    };
  }));
  await page.reload();
  await button(page,'Transition into scene 2: Push').click();
  await watch(page,[0,0,224],[224,224,16]);
  await button(page.getByRole('dialog',{name:/^Transition into scene 2/}),'Play it').click();
  await expect.poll(()=>page.evaluate(()=>window.seen),{timeout:10000}).toBe(true);
  const pause=button(page,'Pause');
  if(await pause.isVisible())await pause.click();
  await button(page,'Generate').click();
  const dialog=page.getByRole('dialog',{name:/export|generate|ready/i});
  await button(dialog,'Export video').click();
  await expect(button(dialog,'Download')).toBeVisible({timeout:30000});
  await button(dialog,'Close').click();
  await page.goto('./#/videos');
  await page.locator('a[href^="#/watch/"]').first().click();
  const player=page.locator('.wa-player video');
  await expect.poll(()=>player.evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2);
  const at=async time=>{
    await player.evaluate((v,time)=>new Promise(done=>{v.onseeked=done;v.currentTime=time;}),time);
    return (await sides(page,'.wa-player video')).map(([r,g,b])=>b>150&&r<100?'blue':r>150&&g>150&&b<100?'yellow':[r,g,b].join('/')).join();
  };
  expect([await at(2.7),await at(3.75),await at(5)]).toEqual(['blue,blue','blue,yellow','yellow,yellow']);
});
