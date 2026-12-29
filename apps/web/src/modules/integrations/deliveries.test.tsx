// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { AppProvider } from '../../services.tsx';
import { setUpBrowser } from '../../test/browser.ts';
import IntegrationsScreen from './screen.tsx';
import { endpoint } from './delivery-client.ts';

test('a user can decline a scheduled file transfer before any bytes leave the page, then approve and disconnect',async()=>{
  setUpBrowser();
  location.hash='#/integrations?tool=Dropbox';
  const store=await openStore('deliveries-test');
  const file=await store.addAsset({kind:'video',name:'talk.webm',blob:new Blob(['finished clip'],{type:'video/webm'})});
  await store.exports.put({id:'saved-clip',assetId:file.id,projectId:'private',mimeType:'video/webm',createdAt:1,durationSec:8,title:'Weekly video'});
  const container=document.createElement('div');
  document.body.append(container);
  const root=createRoot(container);
  const confirm=vi.fn().mockReturnValue(false);
  let paired=true;
  const sent:RequestInit[]=[];
  const requests=vi.fn(async(url:string,options:RequestInit)=>{
    expect(options.redirect).toBe('error');
    expect(new Headers(options.headers).get('authorization')).toBe('Bearer window-code');
    if(url===endpoint+'/state') return Response.json({connected:paired,oauth:true,rules:[],runs:[],history:[]});
    if(url===endpoint+'/rules') {
      sent.push(options);
      return Response.json({id:'rule',incoming:null,outgoing:null});
    }
    if(url===endpoint+'/dropbox' && options.method==='DELETE') {
      paired=false;
      return Response.json({ok:true});
    }
    throw Error('Unexpected call');
  });
  vi.stubGlobal('fetch',requests);
  vi.stubGlobal('confirm',confirm);
  const click=async(label:string)=>act(async()=>{
    const button=[...container.querySelectorAll('button')].find(b=>b.textContent===label);
    expect(button, label).toBeDefined();
    button!.click();
  });
  try {
    await act(async()=>root.render(<AppProvider store={store}><IntegrationsScreen/></AppProvider>));
    expect(container.textContent).toContain('files.content.write');
    const code=container.querySelector<HTMLInputElement>('input[type=password]')!;
    await act(async()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(code,'window-code');
      code.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await click('Pair this window');
    expect(container.textContent).toContain('Connected for file uploads');
    const select=container.querySelector<HTMLOptionElement>('option[value=saved-clip]')!.parentElement as HTMLSelectElement;
    await act(async()=>{
      select.value='saved-clip';
      select.dispatchEvent(new Event('change',{bubbles:true}));
    });
    await click('Review delivery');
    expect(confirm.mock.calls[0]![0]).toContain('Weekly video');
    expect(sent).toHaveLength(0);
    confirm.mockReturnValue(true);
    await click('Review delivery');
    await act(async()=>{ await vi.waitFor(()=>expect(sent).toHaveLength(1)); });
    const request=sent[0]!;
    const header=new Headers(request.headers).get('x-delivery')!;
    const data=JSON.parse(Buffer.from(header,'base64url').toString('utf8'));
    expect(data).toMatchObject({approved:true,id:'saved-clip',title:'Weekly video',destination:'dropbox',trigger:'now',format:'webm'});
    expect(data).not.toHaveProperty('projectId');
    expect(data).not.toHaveProperty('assetId');
    expect(await (request.body as Blob).text()).toBe('finished clip');
    await click('Disconnect Dropbox');
    expect(paired).toBe(false);
    expect(container.textContent).toContain('Connect Dropbox');
  } finally {
    await act(async()=>root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
