import {readFile} from 'node:fs/promises';
import {button,createVideo,expect} from './fixtures.mjs';

export const read=name=>readFile(new URL('../../docs/local-runs/'+name,import.meta.url));
export const speech=JSON.parse((await read('speech.json')).toString());
const source=(await read('speech.wav')).toString('base64');
const picture=(await read('pixel.png')).toString('base64');

export async function open(page,width){
  await page.setViewportSize({width,height:860});
  await page.goto('./');
  await createVideo(page,speech.text);
  await button(page,/Save now/).click();
  await expect(button(page,'Saved in this browser. Save now')).toBeVisible();
  // Attach the two locally generated assets to a fresh project. No new model runs.
  await page.evaluate(({picture,source})=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('ov-studio');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction(['projects','assets','avatars'],'readwrite');
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onerror=()=>reject(tx.error);
      const req=tx.objectStore('projects').get(location.hash.split('/').pop());
      const createdAt=Date.now(),consent={basis:'synthetic',attestedAt:createdAt};
      const blob=(raw,type)=>new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type});
      tx.objectStore('assets').put({id:'fruit',kind:'image',name:'Apple',blob:blob(picture,'image/png'),createdAt});
      tx.objectStore('assets').put({id:'words',kind:'audio',name:'Heart recording',blob:blob(source,'audio/wav'),createdAt,consent});
      tx.objectStore('avatars').put({id:'speaker',name:'Orchard',photoAssetId:'fruit',consent,createdAt});
      req.onsuccess=()=>{
        const p=req.result,s=p.scenes[0];
        s.background={kind:'color',color:'#18334a'};
        Object.assign(s.layout,{mode:'circle',scale:.55,x:.5,y:.32});
        s.avatarId='speaker';
        s.audioAssetId='words';
        tx.objectStore('projects').put(p);
      };
    };
  }),{source,picture});
  await page.reload();
  await expect(button(page,'Play the recording')).toBeVisible();
}

