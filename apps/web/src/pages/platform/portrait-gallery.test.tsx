// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { AppProvider } from '../../services.tsx';
import { setUpBrowser } from '../../test/browser.ts';
import { PortraitGallery } from './portrait-tools.tsx';

test('an illustration starts a real multi-scene draft and a withdrawn permission blocks reuse', async () => {
  setUpBrowser();
  const store = await openStore('portrait-gallery');
  document.body.innerHTML = '<main></main>';
  const root = createRoot(document.querySelector('main')!);
  const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === text)!;
  const click = async (text: string) => act(async () => button(text).click());
  const wait = async (predicate: () => boolean) => {
    for (let i = 0; i < 80 && !predicate(); i++)
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(predicate()).toBe(true);
  };
  try {
    await act(async () => root.render(<AppProvider store={store}><PortraitGallery /></AppProvider>));
    expect(button('Open in Studio').disabled).toBe(true);
    await click('List');
    expect(document.querySelector('.cw-list')).toBeTruthy();
    await click('Sage');
    await wait(() => !button('Open in Studio').disabled);
    await act(async () => {
      const field = document.querySelector('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, 'Start here.\n\nNext scene.');
      field.dispatchEvent(new Event('input', {bubbles: true}));
      const shape = document.querySelector<HTMLSelectElement>('select[aria-label="Video shape"]')!;
      shape.value = '9:16';
      shape.dispatchEvent(new Event('change', {bubbles: true}));
    });
    await click('Open in Studio');
    await wait(() => location.hash.startsWith('#/studio/'));
    const [avatar] = await store.avatars.list();
    const [project] = await store.projects.list();
    expect(project!.aspect).toBe('9:16');
    expect(project!.scenes.map(scene => scene.script)).toEqual(['Start here.', 'Next scene.']);
    expect(project!.scenes.every(scene => scene.avatarId === avatar!.id && scene.layout.speechMotion === 'lively')).toBe(true);
    await act(async () => store.avatars.put({...avatar!, consent: {...avatar!.consent, attestedAt: 0}}));
    await wait(() => button('Open in Studio').disabled);
    expect(document.querySelector('[href="#/platform/identity-vault"]')).toBeTruthy();
  } finally {
    await act(async () => root.unmount());
  }
});
