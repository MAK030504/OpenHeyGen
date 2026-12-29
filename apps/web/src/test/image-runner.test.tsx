// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { openStore } from '@openheygen/studio-core';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { AppProvider } from '../services.tsx';
import Settings from '../pages/settings.tsx';
import CreativeStudio from '../pages/creative.tsx';
import { setUpBrowser } from './browser.ts';

test('pairs in memory, installs on consent, then uses the downloaded model in a new video', async () => {
  setUpBrowser(); localStorage.clear(); sessionStorage.clear();
  document.body.innerHTML = '<main></main>';
  const root = createRoot(document.querySelector('main')!);
  const store = await openStore('image-runner-flow');
  const calls: string[] = []; let downloading = false; let finished = false;
  const model = 'suggested.safetensors';
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(path);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer secret-token');
    if (path === '/install') { downloading = true; return Response.json({ ok: true }, { status: 202 }); }
    if (path === '/generate') {
      expect(JSON.parse(String(init.body))).toMatchObject({ model, prompt: 'A landscape' });
      return Response.json({ image: 'data:image/png;base64,aW1hZ2U=' });
    }
    return Response.json({
      gpu: 'Example GPU', memoryGB: 16, vramGB: 8, diskGB: 60, comfy: true, providers: [],
      models: finished ? ['old.safetensors', model] : ['old.safetensors'],
      recommendation: { id: 'example', name: model, gb: 3, license: 'Example terms', url: 'https://example.org', installed: finished },
      reason: 'Fits the available memory', installing: downloading && !finished, progress: 45,
    });
  });
  vi.stubGlobal('fetch', mock);
  const click = async (e: HTMLElement) => act(async () => e.click());
  const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === label)!;
  async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  try {
    await act(async () => root.render(<AppProvider store={store}><Settings /></AppProvider>));
    await click(button('Advanced'));
    await click(document.querySelector<HTMLInputElement>('#stage-image input[type=radio]')!);
    await type(document.querySelector<HTMLInputElement>('#stage-image input[type=password]')!, 'secret-token');
    await click(button('Connect image runner'));
    expect(calls).toEqual(['/status']);
    expect(document.body.textContent).toContain('Example GPU');
    expect(button('Download model').disabled).toBe(true);
    await click(document.querySelector<HTMLInputElement>('.pg-model input[type=checkbox]')!);
    await click(button('Download model'));
    expect(calls).toEqual(['/status', '/install', '/status']);
    expect(document.querySelector('progress')?.value).toBe(45);
    finished = true;
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 1600)); });
    expect(document.querySelector<HTMLSelectElement>('#stage-image select')?.value).toBe(model);
    expect(JSON.stringify([sessionStorage, localStorage])).not.toContain('secret-token');
    location.hash = '#/creative/image';
    await act(async () => root.render(<AppProvider store={store}><CreativeStudio /></AppProvider>));
    await type(document.querySelector('textarea')!, 'A landscape');
    await click(button('Generate'));
    for (let n = 0; n < 60 && !button('Use as background in a new video'); n++)
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); });
    expect(document.body.textContent).toContain('Saved in Media');
    await click(button('Use as background in a new video'));
    const [project] = await store.projects.list(); const [asset] = await store.assets.list();
    expect(asset!.name).toBe('A landscape');
    expect(project!.scenes[0]!.background).toEqual({ kind: 'image', assetId: asset!.id });
  } finally { await act(async () => root.unmount()); vi.unstubAllGlobals(); }
});
