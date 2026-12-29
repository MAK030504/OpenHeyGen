// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import { providers } from '@openheygen/providers';
import { openStore, type StudioStore } from '@openheygen/studio-core';
import { AppProvider } from '../../services.tsx';
import { setUpBrowser } from '../../test/browser.ts';
import { VoiceLabDialog, type LabMode } from './lab.tsx';

const provider=providers.find(p=>p.voice?.lab?.professional)!;
const savedKey='ov.keys.'+provider.manifest.id;
const close=vi.fn(), reload=vi.fn(), request=vi.fn();
let root:Root, store:StudioStore;
beforeEach(async()=>{
  setUpBrowser();
  sessionStorage.clear();
  localStorage.clear();
  localStorage.setItem('ov.settings',JSON.stringify({sources:{voice:provider.manifest.id}}));
  localStorage.setItem(savedKey,JSON.stringify({apiKey:'test'}));
  vi.clearAllMocks();
  vi.stubGlobal('fetch',request);
  vi.spyOn(window,'confirm').mockReturnValue(true);
  document.body.innerHTML='<div id="root"></div>';
  root=createRoot(document.getElementById('root')!);
  store=await openStore(crypto.randomUUID());
});
afterEach(async()=>{
  await act(async()=>root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const open=(mode:LabMode)=>act(async()=>root.render(<AppProvider store={store}>
  <VoiceLabDialog mode={mode} close={close} reload={reload}/>
</AppProvider>));
function button(name:string) {
  const found=[...document.querySelectorAll('button')].find(e=>e.textContent===name);
  expect(found, document.body.textContent??'').toBeDefined();
  return found!;
}
const press=(name:string)=>act(async()=>button(name).click());
const accept=()=>act(async()=>document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
const type=(field:string,value:string)=>act(async()=>{
  const input=document.querySelector<HTMLInputElement>(field)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value')!.set!.call(input,value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
});
test('enrollment needs consent and loads the newly created provider profile', async()=>{
  request.mockResolvedValueOnce(Response.json({voice_id:'own'})).mockResolvedValueOnce(Response.json({
    voice_id:'own', name:'My narration',is_owner:true,category:'professional',samples:[],
  }));
  await open('clone');
  await press('Professional clone');
  await type('input[placeholder]','My narration');
  expect(button('Create professional profile').disabled).toBe(true);
  expect(request).not.toHaveBeenCalled();
  await accept();
  await press('Create professional profile');
  expect(reload).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(2);
  expect(document.body.textContent).toContain('Add solo recordings');
  expect(document.body.textContent).toContain('Verification required');
});
test('design changes invalidate consent and the previous voice samples',async()=>{
  request.mockResolvedValueOnce(Response.json({previews:[{audio_base_64:btoa('preview'),generated_voice_id:'design'}]}));
  await open('design');
  await type('input[placeholder]','My narration');
  await type('textarea','Expressive and warm with a quiet tone.');
  expect(button('Generate previews').disabled).toBe(true);
  await accept();
  await press('Generate previews');
  expect(button('Save voice 1').disabled).toBe(false);
  await type('textarea','Quiet and clear with a steady pace.');
  expect(document.querySelector('audio')).toBeNull();
  expect(button('Generate previews').disabled).toBe(true);
  expect(request).toHaveBeenCalledOnce();
});
test('conversion measures both recordings and saves the chosen result to Media',async()=>{
  request.mockResolvedValueOnce(new Response('sec=2',{headers:{'content-type':'audio/mpeg'}}));
  await open({id:'reader',name:'Reader'});
  await act(async()=>{
    const input=document.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input,'files',{value:[new File(['sec=2.25'],'mic.wav',{type:'audio/wav'})]});
    input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  expect(button('Convert now').disabled).toBe(true);
  await accept();
  await press('Convert now');
  expect(document.body.textContent).toContain('Original 2.250 s · Result 2.000 s');
  expect(button('Match original length').disabled).toBe(false);
  await press('Save to Media');
  await act(async()=>{await vi.waitFor(async()=>expect(await store.assets.list()).toHaveLength(1));});
  expect(await (await store.assets.list())[0]!.blob.text()).toBe('sec=2');
});
test('disconnect removes local credentials without contacting the provider or withdrawing voices',async()=>{
  await open({id:'own',name:'Narration',owned:true});
  expect(button('Withdraw voice')).toBeDefined();
  await press('Disconnect '+provider.manifest.name);
  expect(request).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
  expect(localStorage.getItem(savedKey)).toBeNull();
  expect(sessionStorage.getItem(savedKey)).toBeNull();
});
