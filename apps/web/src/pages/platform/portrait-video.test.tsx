// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { AppProvider } from '../../services.tsx';
import { setPairing } from '../../lib/media.ts';
import { setUpBrowser } from '../../test/browser.ts';
import { clearToolDrafts } from '../common/tool-draft.ts';
import { FaceSwapTool, LipSyncTool } from './portrait-tools.tsx';

// jsdom's FileReader cannot read node:buffer files, which the IndexedDB stand-in needs.
vi.mock('../../editor/video-layer.ts', () => ({
  dataUrl: async (blob: Blob) => 'data:' + blob.type + ';base64,' + btoa(await blob.text()),
}));

const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text);
const click = (text: string) => act(async () => button(text)!.click());
async function wait(predicate: () => boolean) {
  for (let i = 0; i < 100 && !predicate(); i++)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  expect(predicate(), document.body.textContent ?? '').toBe(true);
}
async function field(input: HTMLInputElement | HTMLSelectElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', {bubbles:true}));
  });
}
async function upload(selector: string, file: File) {
  const input = document.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.defineProperty(input, 'files', {configurable:true, value:[file]});
    input.dispatchEvent(new Event('change', {bubbles: true}));
  });
}

beforeEach(async () => {
  setUpBrowser();
  await clearToolDrafts();
  document.body.innerHTML = '<main></main>';
  Object.defineProperties(HTMLVideoElement.prototype, {
    videoWidth: {value:1280, configurable:true},
    videoHeight: {value:720, configurable:true},
    duration: {value:5, configurable:true},
  });
});
afterEach(() => {
  setPairing('');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function setup(sync: boolean) {
  const store = await openStore('portrait-job-' + crypto.randomUUID());
  const root = createRoot(document.querySelector('main')!);
  const requests: Record<string,unknown>[] = [];
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    if (url === 'https://media.example/movie.mp4') {
      expect(init.credentials).toBe('omit');
      return new Response('edited clip', {headers:{'content-type':'video/mp4'}});
    }
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer example-only');
    if (url.endsWith('/status')) return Response.json({
      models:[], providers:['fal'], comfy:false, memoryGB:10, gpu:'GPU', diskGB:20, vramGB:0,
      recommendation:null, reason:'', installing:false, progress:0,
    });
    expect(url).toBe('http://127.0.0.1:8789/media');
    const request = JSON.parse(String(init.body));
    requests.push(request);
    return Response.json(request.action === 'submit' ? {requestId:'job-1'} : {url:'https://media.example/movie.mp4'});
  });
  vi.stubGlobal('fetch', mock);
  const render = (key: string) => act(async () => root.render(
    <AppProvider key={key} store={store}>{sync ? <LipSyncTool/> : <FaceSwapTool/>}</AppProvider>));
  const send = sync ? 'Match lip movements · Paid' : 'Swap faces · Paid';
  await render('first');
  await wait(() => !button('Save draft')?.disabled);
  expect(button(send)).toBeUndefined();
  expect(document.body.textContent).toContain('Requires your own fal key');
  const pair = async () => {
    await field(document.querySelector<HTMLInputElement>('input[type=password]')!, 'example-only');
    await click('Connect image runner');
    await wait(() => !!button(send));
  };
  await pair();
  expect(button(send)?.disabled).toBe(true);
  await upload('input[type=file][accept^="video/"]', new File(['source'], 'source.mp4', {type:'video/mp4'}));
  await wait(() => !!button('Change video'));
  return {store, render, pair, send, requests, close: () => act(() => root.unmount())};
}

it('checks every face, clears grants after reopening, and blocks a revoked saved portrait', async () => {
  const {store, render, pair, send, requests, close} = await setup(false);
  try {
    const image = await store.addAsset({name:'Portrait', kind:'image', blob:new Blob(['source'], {type:'image/png'})});
    const avatar = {
      id:'guest', name:'Guest', createdAt: 1, photoAssetId:image.id,
      consent:{attestedAt:1, basis:'permission' as const, derivatives:true, sharing:true},
    };
    await act(async () => store.avatars.put(avatar));
    await wait(() => !!document.querySelector('[aria-label="Saved portrait 1"]'));
    await field(document.querySelector<HTMLInputElement>('.pt-ref input[type=text]')!, 'the host');
    await field(document.querySelector<HTMLSelectElement>('[aria-label="Saved portrait 1"]')!, 'guest');
    const grant = () => document.querySelector<HTMLInputElement>('.pt-ref input[type=checkbox]');
    await wait(() => !!grant());
    expect(button(send)?.disabled).toBe(true);
    await act(async () => grant()!.click());
    expect(button(send)?.disabled).toBe(false);
    await click('Swap another face');
    expect(button(send)?.disabled).toBe(true);
    await click('Undo');
    expect(button(send)?.disabled).toBe(false);
    await click('Redo');
    expect(button(send)?.disabled).toBe(true);
    await click('Remove face 2');
    await click('Save draft');
    await wait(() => !!button('Saved'));
    await render('reopen');
    await wait(() => !!grant());
    await pair();
    expect(grant()?.checked).toBe(false);
    expect(document.body.textContent).toContain('source.mp4');
    await act(async () => grant()!.click());
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(true).mockReturnValueOnce(false);
    await click(send);
    await wait(() => confirm.mock.calls.length === 2);
    expect(requests).toHaveLength(0);
    await act(async () => store.avatars.put({...avatar, consent: {...avatar.consent, attestedAt:0}}));
    await wait(() => !!document.querySelector('.pt-ref [href="#/platform/permissions"]'));
    expect(button(send)?.disabled).toBe(true);
  } finally { await close(); }
});

it('keeps lip sync timing and quality through undo and sends only after both confirmations', async () => {
  const {store, send, requests, close} = await setup(true);
  try {
    await upload('input[aria-label="New recording"]', new File(['sec=5'], 'voice.wav', {type:'audio/wav'}));
    const selects = document.querySelectorAll<HTMLSelectElement>('.ht-card select');
    await field(selects[0]!, 'bounce');
    await field(selects[1]!, 'lipsync-2-pro');
    await click('Undo');
    expect(selects[1]!.value).toBe('lipsync-2');
    await click('Redo');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    await click(send);
    expect(requests).toHaveLength(0);
    confirm.mockReturnValue(true);
    await click(send);
    await wait(() => !!button('Save to library'));
    expect(confirm).toHaveBeenCalledTimes(3);
    expect(requests).toMatchObject([
      {kind:'lipsync', action:'submit', confirmed:true, rights:true, syncMode:'bounce', lipModel:'lipsync-2-pro'},
      {kind:'lipsync', action:'status', requestId:'job-1'},
    ]);
    expect(document.querySelector('a[download]')?.getAttribute('download')).toBe('Lip sync.mp4');
    await click('Save to library');
    await wait(() => !!button('Saved'));
    const [asset] = await store.assets.list();
    expect(await asset?.blob.text()).toBe('edited clip');
  } finally { await close(); }
});
