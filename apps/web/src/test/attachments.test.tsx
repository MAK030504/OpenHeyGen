// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { openStore } from '@openheygen/studio-core';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { Root } from '../root.tsx';
import { AppProvider } from '../services.tsx';
import { openWithFiles } from '../pages/common/attachments.tsx';
import { setUpBrowser } from './browser.ts';

async function waitFor(selector: string) {
  for (let i = 0; i < 200; i++) {
    const element = document.querySelector<HTMLElement>(selector);
    if (element) return element;
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
  throw new Error(`Missing ${selector} on ${location.hash}`);
}

test.each(['home', 'avatar'])('%s sends attached scripts and pictures to Studio without using a writer', async (page) => {
  setUpBrowser();
  location.hash = '#/' + page;
  const store = await openStore('attachments-' + page);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  try {
    await act(async () => root.render(<AppProvider store={store}><Root /></AppProvider>));
    const input = await waitFor('input[aria-label="Attach pictures and documents"]');
    const choose = async (...files: File[]) => {
      Object.defineProperty(input, 'files', { configurable: true, value: files });
      await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    };
    await choose(new File([''], 'empty.txt'));
    expect((await waitFor('form [role=alert]')).textContent).toContain('No script');
    const photo = new File(['pixels'], 'scene.jpg', { type: 'image/jpeg' });
    await choose(photo, new File(['# Title\n\n**First**.\n\nSecond.'], 'script.md'), new File(['Discard.'], 'extra.txt'));
    const remove = await waitFor('[aria-label="Remove extra.txt"]');
    await act(async () => remove.click());
    expect(await store.assets.list()).toHaveLength(0);
    const send = await waitFor('.hm-send, .av-go');
    await act(async () => send.click());
    await waitFor('textarea.ed-text');
    const [project] = await store.projects.list();
    const [asset] = await store.assets.list();
    expect(asset?.name).toBe('scene.jpg');
    expect(project?.scenes.map((s) => s.script)).toEqual(['First.', 'Second.']);
    expect(project?.scenes[0]?.background).toEqual({ kind: 'image', assetId: asset!.id });
    expect(project?.scenes[1]?.background.kind).toBe('color');
  } finally {
    await act(async () => root.unmount());
  }
});

test('a failed project save removes the pictures it just created', async () => {
  const store = await openStore('attachments-fail');
  vi.spyOn(store.projects, 'put').mockRejectedValueOnce(new Error('Out of space'));
  const picture = { id: 'preview', name: 'slide.png', picture: new Blob(['png'], { type: 'image/png' }) };
  await expect(openWithFiles(store, {}, [picture], new AbortController().signal)).rejects.toThrow('Out of space');
  expect(await store.assets.list()).toHaveLength(0);
});
