import {button,createVideo,expect,test} from './fixtures.mjs';

// Chrome supplies its own virtual microphone and virtual tab. Only the permission error and delay tests intercept a result.
test.use({launchOptions:{args:['--use-fake-device-for-media-stream=display-media-type=browser','--use-fake-ui-for-media-stream']}});

async function open(page,width=1440){
  await page.addInitScript(()=>{
    localStorage.setItem('ov.settings',JSON.stringify({theme:'dark'}));
    window.tracks=[];
    window.tried=[];
    window.recordings=[];
    const media=navigator.mediaDevices;
    for(const method of ['getUserMedia','getDisplayMedia']){
      const request=media[method].bind(media);
      media[method]=async options=>{
        window.tried.push([method,options]);
        if(window.denied===method)throw new DOMException('No permission','NotAllowedError');
        const stream=await request(options);
        for(const track of stream.getTracks()){
          const settings=track.getSettings();
          const fake=track.kind==='audio'?/fake/i.test(track.label):
            track.getSettings().displaySurface==='browser' && track.getSettings().width===innerWidth && track.getSettings().height===innerHeight;
          if(!fake){stream.getTracks().forEach(t=>t.stop());throw Error('Only virtual device streams may be used in this test. '+JSON.stringify([track.kind,settings.displaySurface,settings.width,settings.height,innerWidth,innerHeight]));}
          window.tracks.push(track);
        }
        if(window.delay===method)await new Promise(resolve=>{window.approve=resolve;});
        return stream;
      };
    }
    const start=MediaRecorder.prototype.start;
    MediaRecorder.prototype.start=function(...args){
      const since=performance.now();
      this.addEventListener('stop',()=>{window.wallSeconds=(performance.now()-since)/1000;},{once:true});
      window.recordings.push(this.stream.getTracks().map(t=>t.kind).sort());
      return start.apply(this,args);
    };
  });
  await page.setViewportSize({width,height:860});
  await page.goto('./');
  await createVideo(page,'Showing the apple harvest.');
  expect(await page.evaluate(()=>window.tried)).toEqual([]);
}
const tracks=page=>page.evaluate(()=>window.tracks.map(t=>t.readyState));
const record=async(page,width=1440)=>{
  if(width===390)await button(page,'Tools').click();
  await button(page,'Screen Recorder').click();
  await expect(button(page,'Record screen')).toBeVisible();
  expect(await page.evaluate(()=>window.tried)).toEqual([]);
};
const hide=page=>page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
  delete document.hidden;
});
async function screen(page,width,state){
  if(process.env.RECORD_WORKSPACE!=='yes')return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'docs/screens/studio-record-'+state+'-'+width+'.jpg',type:'jpeg',quality:87,animations:'disabled'});
}
const saved=page=>page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('ov-studio');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
    const db=open.result;
    const tx=db.transaction(['projects','assets']);
    const assets=tx.objectStore('assets').getAll();
    const request=tx.objectStore('projects').get(location.hash.split('/').pop());
    tx.oncomplete=()=>{
      db.close();
      const scene=request.result.scenes[0];
      resolve({audio:scene.audioAssetId,volumes:scene.elements.map(e=>e.video?.volume),stored:assets.result.map(a=>a.kind).sort()});
    };
  };
}));

for(const width of [1440,390]){
  test('actual virtual display and microphone, review and single insertion at '+width,async({page})=>{
    await open(page,width);
    await record(page,width);
    await page.getByRole('switch',{name:'Include microphone'}).check();
    await button(page,'Record screen').click();
    await expect(button(page,'Stop and review')).toBeVisible();
    await expect.poll(()=>tracks(page)).toEqual(['live','live']);
    await expect(page.getByRole('timer')).toHaveText(/0:01|0:02/);
    await screen(page,width,'active');
    await button(page,'Pause recording').click();
    await expect(button(page,'Resume recording')).toBeVisible();
    const frozen=await page.getByRole('timer').textContent();
    await page.waitForTimeout(1200);
    await expect(page.getByRole('timer')).toHaveText(frozen);
    await button(page,'Resume recording').click();
    await expect(page.getByRole('timer')).not.toHaveText(frozen);
    await button(page,'Stop and review').click();
    await expect.poll(()=>tracks(page)).toEqual(['ended','ended']);
    expect(await page.evaluate(()=>window.recordings)).toEqual([['audio','video']]);
    expect(await page.evaluate(()=>window.tried)).toEqual([['getDisplayMedia',{video:true,audio:false}],['getUserMedia',{audio:true,video:false}]]);
    const preview=page.getByLabel('Recording preview');
    await expect.poll(()=>preview.evaluate(el=>el.readyState)).toBeGreaterThanOrEqual(2);
    const elapsed=await preview.evaluate(el=>({video:el.duration,wall:window.wallSeconds}));
    expect(elapsed.video).toBeGreaterThan(1.5);
    expect(elapsed.wall-elapsed.video).toBeGreaterThan(.9);
    await preview.evaluate(el=>el.play());
    await expect.poll(()=>preview.evaluate(el=>el.currentTime)).toBeGreaterThan(.05);
    await preview.evaluate(el=>el.pause());
    await expect(button(page,'Add to scene 1')).toBeInViewport({ratio:1});
    await expect(button(page,'Discard recording')).toBeInViewport({ratio:1});
    await screen(page,width,'review');
    expect(await saved(page)).toEqual({audio:null,volumes:[],stored:[]});
    await button(page,'Add to scene 1').click();
    await expect(button(page,'Record screen')).toBeVisible();
    await button(page,/Save now/).click();
    await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
    expect(await saved(page)).toEqual({audio:null,volumes:[1],stored:['image','video']});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  });
}

test('standalone microphone playback, second take cancellation and preservation of the original preview',async({page})=>{
  await open(page);
  await button(page,'Record your voice').click();
  const dialog=page.getByRole('dialog');
  await button(dialog,'Start recording').click();
  await expect(dialog.getByRole('timer')).toHaveText(/0:01|0:02/);
  await button(dialog,'Stop').click();
  await expect(button(dialog,'Use recording')).toBeEnabled();
  await expect.poll(()=>tracks(page)).toEqual(['ended']);
  await button(dialog,'Play the recording').click();
  await button(dialog,'Stop').click();
  await button(dialog,'Record again').click();
  await button(dialog,'Cancel recording').click();
  await expect.poll(()=>tracks(page)).toEqual(['ended','ended']);
  await button(dialog,'Use recording').click();
  await expect(button(dialog,'Use this recording')).toBeDisabled();
  expect(await saved(page)).toEqual({audio:null,volumes:[],stored:[]});
});

test('denial releases an already acquired display and offers another try',async({page})=>{
  await open(page);
  await record(page);
  await page.evaluate(()=>{window.denied='getDisplayMedia';});
  await button(page,'Record screen').click();
  await expect(page.getByRole('alert')).toContainText('Screen sharing was cancelled or blocked');
  await page.evaluate(()=>{window.denied='getUserMedia';});
  await page.getByRole('switch',{name:'Include microphone'}).check();
  await button(page,'Record screen').click();
  await expect(page.getByRole('alert')).toContainText('microphone is blocked');
  await expect.poll(()=>tracks(page)).toEqual(['ended']);
  await expect(button(page,'Record screen')).toBeEnabled();
  expect(await page.evaluate(()=>window.recordings)).toEqual([]);
});

test('a late microphone grant after cancelling cannot start a recording',async({page})=>{
  await open(page);
  await button(page,'Record your voice').click();
  await page.evaluate(()=>{window.delay='getUserMedia';});
  await button(page,'Start recording').click();
  await page.waitForFunction(()=>!!window.approve);
  await button(page,'Cancel request').click();
  await page.evaluate(()=>window.approve());
  await expect.poll(()=>tracks(page)).toEqual(['ended']);
  expect(await page.evaluate(()=>window.recordings)).toEqual([]);
  await expect(button(page,'Start recording')).toBeEnabled();
});

for(const kind of ['screen','microphone']) test('hiding the page ends '+kind+' capture without a review or saved media',async({page})=>{
  await open(page);
  if(kind==='screen'){
    await record(page);
    await button(page,'Record screen').click();
  }else{
    await button(page,'Record your voice').click();
    await button(page,'Start recording').click();
  }
  await expect(button(page,'Cancel recording')).toBeVisible();
  await expect.poll(()=>tracks(page)).toEqual(['live']);
  await hide(page);
  await expect.poll(()=>tracks(page)).toEqual(['ended']);
  await expect(page.getByRole('alert')).toContainText('Studio was hidden');
  expect(await saved(page)).toEqual({audio:null,volumes:[],stored:[]});
});

test('discard, changing phone tabs and leaving the panel all release the virtual screen',async({page})=>{
  await open(page,390);
  await record(page,390);
  await button(page,'Record screen').click();
  await expect(page.getByRole('timer')).toHaveText(/0:01|0:02/);
  await button(page,'Stop and review').click();
  await button(page,'Discard recording').click();
  await expect.poll(()=>tracks(page)).toEqual(['ended']);
  await button(page,'Record screen').click();
  await button(page,'Cancel recording').click();
  await expect.poll(()=>tracks(page)).toEqual(['ended','ended']);
  await button(page,'Record screen').click();
  await expect(button(page,'Cancel recording')).toBeVisible();
  await button(page,'Script').click();
  await expect.poll(()=>tracks(page)).toEqual(['ended','ended','ended']);
  await button(page,'Tools').click();
  await button(page,'Record screen').click();
  await expect(button(page,'Cancel recording')).toBeVisible();
  await button(page,'Media').click();
  await expect.poll(()=>tracks(page)).toEqual(['ended','ended','ended','ended']);
  expect(await saved(page)).toEqual({audio:null,volumes:[],stored:[]});
});

const LONG='We picked every apple in the orchard before the first frost came down. '.repeat(14).trim();
const top=dialog=>dialog.getByRole('region',{name:'Teleprompter'}).evaluate(el=>el.scrollTop);
for(const [width,motion] of [[1440,'no-preference'],[390,'reduce'],[320,'reduce']]){
  test('the teleprompter counts down, scrolls with the recording and keeps its settings at '+width,async({page})=>{
    await page.emulateMedia({reducedMotion:motion});
    await open(page,width);
    await page.getByLabel('Script for scene 1',{exact:true}).fill(LONG);
    await button(page,'Record your voice').click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('slider',{name:'Scroll speed'}).fill('2');
    await dialog.getByRole('slider',{name:'Text size'}).fill('40');
    await button(dialog,'Rehearse').click();
    await expect.poll(()=>top(dialog)).toBeGreaterThan(20);
    expect(await page.evaluate(()=>window.tried)).toEqual([]);
    await button(dialog,'Stop rehearsing').click();

    await button(dialog,'Start recording').click();
    await expect(dialog.getByRole('status')).toHaveText(/Recording starts in [321]/);
    expect(await top(dialog)).toBe(0);
    expect(await page.evaluate(()=>window.recordings)).toEqual([]);
    await expect(button(dialog,'Stop')).toBeVisible();
    await expect.poll(()=>top(dialog)).toBeGreaterThan(20);
    await button(dialog,'Pause scrolling').click();
    const still=await top(dialog);
    await page.waitForTimeout(600);
    expect(await top(dialog)).toBe(still);
    await button(dialog,'Continue scrolling').click();
    await expect.poll(()=>top(dialog)).toBeGreaterThan(still);
    await button(dialog,'Stop').click();
    await expect(button(dialog,'Use recording')).toBeEnabled();
    await expect.poll(()=>tracks(page)).toEqual(['ended']);
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);

    await page.keyboard.press('Escape');
    await button(page,'Record your voice').click();
    await expect(dialog.getByRole('slider',{name:'Scroll speed'})).toHaveValue('2');
    await expect(dialog.getByRole('slider',{name:'Text size'})).toHaveValue('40');
  });
}

test('cancelling the countdown releases the microphone and records nothing',async({page})=>{
  await open(page);
  await button(page,'Record your voice').click();
  const dialog=page.getByRole('dialog');
  await button(dialog,'Start recording').click();
  await button(dialog,'Cancel countdown').click();
  await expect.poll(()=>tracks(page)).toEqual(['ended']);
  await page.waitForTimeout(3200);
  expect(await page.evaluate(()=>window.recordings)).toEqual([]);
  await dialog.getByRole('switch',{name:'Count down from 3 before recording'}).uncheck();
  await button(dialog,'Start recording').click();
  await expect(button(dialog,'Cancel recording')).toBeVisible({timeout:1500});
});
