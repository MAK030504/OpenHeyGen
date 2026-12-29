// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { browserVoice } from '@openheygen/providers';
import { openStore, type StudioStore } from '@openheygen/studio-core';
import { AppProvider } from '../../services.tsx';
import { setUpBrowser, sound } from '../../test/browser.ts';
import { VoiceCloning, VoiceGenerator } from './speech-tools.tsx';

const calls = vi.hoisted(() => ({ speak: vi.fn(), clone: vi.fn() }));
vi.mock('@openheygen/providers', async load => {
  const real = await load<typeof import('@openheygen/providers')>();
  const provider = {
    ...real.browserVoice,
    manifest: { ...real.browserVoice.manifest, name: 'Test speaker', id: 'speaker', location: 'remote' },
    voice: { ...real.browserVoice.voice, speak: calls.speak, lab: { clone: calls.clone } },
  };
  return { ...real, providers: [...real.providers, provider],
    getProvider: (id: string) => id === 'speaker' ? provider : real.getProvider(id) };
});

let root: Root, store: StudioStore;
beforeEach(async () => {
  setUpBrowser();
  sessionStorage.clear();
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  store = await openStore('voice-tool-' + crypto.randomUUID());
  calls.speak.mockReset().mockResolvedValue({ audio: sound(1) });
  calls.clone.mockReset().mockResolvedValue({ id: 'private-voice', requiresVerification: false });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
});
async function mount(clone: boolean, connected = true) {
  if (connected) localStorage.setItem('ov.settings', JSON.stringify({ sources: { voice: 'speaker' } }));
  await act(async () => root.render(<AppProvider store={store}>{clone ? <VoiceCloning/> : <VoiceGenerator/>}</AppProvider>));
}
const button = (label: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!;
async function press(label: string) {
  expect(button(label).disabled).toBe(false);
  await act(async () => button(label).click());
}
async function prepareClone() {
  await mount(true);
  await press('Upload a recording');
  const name = document.querySelector<HTMLInputElement>('input[maxlength="80"]')!;
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'My reading');
    name.dispatchEvent(new Event('input', { bubbles: true }));
    Object.defineProperty(input, 'files', { value: [new File(['voice sample'], 'private.wav', { type: 'audio/wav' })] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(button('Create my voice clone').disabled).toBe(true);
  await act(async () => document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
}

test('local narration starts with editable examples and offers voice setup before cloning', async () => {
  await mount(false, false);
  await press('Quick lesson');
  expect(document.querySelector('textarea')?.value).toContain('pencil');
  expect(document.body.textContent).toContain(browserVoice.manifest.name);
  await mount(true, false);
  expect(document.querySelector('a[href="#/settings?stage=voice"]')?.textContent).toContain('Set up voice cloning');
  expect(document.querySelector('input[type=file]')).toBeNull();
  expect(calls.clone).not.toHaveBeenCalled();
  expect(calls.speak).not.toHaveBeenCalled();
});

test('declining clone confirmation sends nothing, then a confirmed voice can narrate and save a WAV', async () => {
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  await prepareClone();
  await press('Create my voice clone');
  expect(calls.clone).not.toHaveBeenCalled();
  await press('Create my voice clone');
  expect(calls.clone.mock.calls[0]![0]).toMatchObject({ name: 'My reading', confirmedOwnVoice: true });
  await act(async () => { await vi.waitFor(() => expect(button('Team message')).toBeDefined()); });
  await press('Team message');
  await press('Generate');
  await vi.waitFor(async () => {
    await act(async () => {}); // Let React show what has finished so far.
    expect(document.querySelector('a[download="voice.wav"]')).toBeTruthy();
  }, 4000);
  expect(calls.speak.mock.calls[0]![0]).toMatchObject({ voiceId: 'private-voice', text: expect.stringContaining('notebook') });
  expect(document.querySelector('a[download="voice.wav"]')).toBeTruthy();
  expect(await store.assets.list()).toMatchObject([{ kind: 'audio', creative: { kind: 'voice' }, blob: { type: 'audio/wav' } }]);
});

test('verification holds the new voice out of narration', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  calls.clone.mockResolvedValue({ id: 'pending', requiresVerification: true });
  await prepareClone();
  await press('Create my voice clone');
  expect(document.body.textContent).toContain('Complete verification');
  expect(button('Generate')).toBeUndefined();
  expect(calls.speak).not.toHaveBeenCalled();
});
