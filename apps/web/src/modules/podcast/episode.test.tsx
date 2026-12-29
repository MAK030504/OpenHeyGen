// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { setUpBrowser } from '../../test/browser.ts';
import { AppProvider } from '../../services.tsx';
import { clearToolDrafts } from '../../pages/common/tool-draft.ts';
import { readDialogue, writerDialogue, exampleScript } from './episode.ts';
import { turns } from './script.ts';
import PodcastScreen from './screen.tsx';

test('dialogue import preserves speaker changes, paragraphs and subtitle turn boundaries', async () => {
  setUpBrowser();
  const input = await readDialogue(new File(['**Host:** Where?\r\nGuest: At sea.\r\nNear the island.'], 'show.md'));
  expect(turns(input)).toEqual([{speaker: 0, text: 'Where?'}, {speaker: 1, text: 'At sea. Near the island.'}]);
  const subtitles = 'WEBVTT\n\n00:00.000 --> 00:01.000\nGuest: I see you.\n\n00:01.000 --> 00:02.000\nHost: Welcome.';
  expect(await readDialogue(new File([subtitles], 'show.vtt'))).toBe('Guest: I see you.\nHost: Welcome.');
  await expect(readDialogue(new File(['Host:\nGuest:'], 'empty.txt'))).rejects.toThrow('dialogue');
  expect(writerDialogue(['First question?', 'Answer.'])).toBe('Host: First question?\nGuest: Answer.');
  expect(writerDialogue(['Guest: Thanks.', 'A follow-up.', 'Host: Goodbye.'])).toBe('Guest: Thanks.\nA follow-up.\nHost: Goodbye.');
});

async function until(check: () => boolean) {
  for (let i = 0; i < 100 && !check(); i++)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  expect(check()).toBe(true);
}
test('example, undo, restore, Studio handoff and refusal to reuse missing portraits', async () => {
  setUpBrowser();
  sessionStorage.clear();
  localStorage.clear();
  await clearToolDrafts();
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const store = await openStore('podcast-' + crypto.randomUUID());
  const mount = async () => {
    await act(async () => root.render(<AppProvider store={store}><PodcastScreen/></AppProvider>));
    await until(() => !button('Try an example episode')?.disabled);
  };
  const button = (label: string) => [...document.querySelectorAll('button')].find(b =>
    (b.getAttribute('aria-label') || b.textContent)?.trim() === label)!;
  const host = () => document.querySelector('.pod-cast .pod-pill b')?.textContent;
  const press = async (label: string) => {
    expect(button(label)?.disabled).toBe(false);
    await act(async () => button(label).click());
  };
  try {
    await mount();
    await press('Try an example episode');
    await until(() => host() === 'Sage');
    expect(document.querySelector('textarea')?.value).toBe(exampleScript);
    await press('Swap speakers');
    expect(host()).toBe('Leon');
    await press('Undo');
    expect(host()).toBe('Sage');
    await press('Redo');
    expect(host()).toBe('Leon');
    await press('Save draft');
    await until(() => !!document.body.textContent?.includes('Saved in this browser'));
    await act(async () => root.render(null));
    await mount();
    expect(host()).toBe('Leon');
    await press('Open in Studio');
    await until(() => location.hash.startsWith('#/studio/'));
    const projects = await store.projects.list();
    expect(projects).toHaveLength(1);
    const scenes = projects[0]!.scenes;
    expect(scenes.map(s => s.script)).toEqual(turns(exampleScript).map(t => t.text));
    expect(scenes.map(s => s.avatarId)).toEqual(['illustrated-Leon', 'illustrated-Sage', 'illustrated-Leon', 'illustrated-Sage']);
    expect(scenes[0]?.elements[0]).toMatchObject({type: 'text', text: 'Leon'});
    expect(scenes[0]?.voice?.voiceId).not.toEqual(scenes[1]?.voice?.voiceId);
    await act(async () => store.avatars.remove('illustrated-Leon'));
    await press('Open in Studio');
    await until(() => !!document.body.textContent?.includes('Choose a new presenter'));
    expect(await store.projects.list()).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
  }
});
