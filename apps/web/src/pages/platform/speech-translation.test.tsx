// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openStore, type StudioStore } from '@openheygen/studio-core';
import { AppProvider } from '../../services.tsx';
import { setUpBrowser } from '../../test/browser.ts';
import { clearToolDrafts } from '../common/tool-draft.ts';
import Translate from '../translate.tsx';
import { postcardScript, readScriptFile } from '../translate/intake.ts';
import { handVideo } from '../translate/transfer.ts';
import { spokenCues, translatedCues } from '../translate/video-draft.ts';
import { subtitles } from '../translate/timed.ts';

let root: Root, store: StudioStore;
beforeEach(async () => {
  setUpBrowser();
  await clearToolDrafts();
  sessionStorage.clear();
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  store = await openStore('language-tool-' + crypto.randomUUID());
});
afterEach(async () => { await act(async () => root.unmount()); });

async function until(check: () => boolean) {
  for (let n = 0; n < 100 && !check(); n++)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  expect(check()).toBe(true);
}
const line = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Cue 1 text"]');
async function mount() {
  await act(async () => root.render(<AppProvider store={store}><Translate/></AppProvider>));
  await until(() => !!line());
}
async function press(label: string) {
  const button = [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!;
  expect(button.disabled).toBe(false);
  await act(async () => button.click());
}
async function change(field: HTMLTextAreaElement | HTMLSelectElement, text: string) {
  const select = field instanceof HTMLSelectElement;
  const prototype = select ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event(select ? 'change' : 'input', { bubbles: true }));
  });
}

test('handoff, localized edits, undo, save and reopen keep the source and each language separate', async () => {
  const rows = postcardScript(5.38);
  handVideo({ name: 'Postcard.mp4', blob: new Blob(['clip'], { type: 'video/mp4' }),
    video: true, width: 1280, height: 720, seconds: 5.38 }, 'French', subtitles(rows));
  await mount();
  expect(line()?.value).toBe(rows[0]!.text);
  expect(document.querySelector('[aria-label="Translate to: French"]')).toBeTruthy();
  await change(document.querySelector<HTMLSelectElement>('.tr-card select')!, 'French');
  await change(line()!, 'Le ciel est bleu.');
  await press('Undo');
  expect(line()?.value).toBe(rows[0]!.text);
  await press('Redo');
  expect(line()?.value).toBe('Le ciel est bleu.');
  await act(async () => document.querySelector<HTMLInputElement>('.tr-card .pg-check input')!.click());
  await press('Save draft');
  await until(() => !!document.body.textContent?.includes('Saved in this browser'));
  await act(async () => root.render(null));
  location.hash = '#/translate/ai-dubbing';
  await mount();
  expect(document.querySelector('h1')?.textContent).toBe('Dub a video');
  expect(document.querySelector<HTMLInputElement>('.tr-card .pg-check input')?.checked).toBe(false);
  expect(line()?.value).toBe('Le ciel est bleu.');
  await press('Original');
  expect(line()?.value).toBe(rows[0]!.text);
});

test('a translation retains turn timing and speaker labels but never copies recordings', async () => {
  const source = spokenCues([{ text: 'Speaker 1 · Hello', start: 0, end: 1 }]);
  expect(source[0]).toMatchObject({ speaker: 'Speaker 1', text: 'Hello' });
  source[0]!.recording = new File(['audio'], 'sample.wav');
  expect(translatedCues(source, ['Salut'])).toEqual([{ text: 'Salut', speaker: 'Speaker 1', start: 0, end: 1 }]);
  expect(() => translatedCues(source, ['  '])).toThrow('missing');
  const imported = await readScriptFile(new File(['First line\n\nSecond line'], 'text.txt'), 5);
  expect(imported.length).toBe(2);
  expect(imported[1]!.end).toBe(5);
  await expect(readScriptFile(new File(['1\n00:00:01,000 --> 00:00:03,500\nHello'], 'out.srt'), 2)).rejects.toThrow();
});
