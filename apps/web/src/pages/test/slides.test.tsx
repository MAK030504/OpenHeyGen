// @vitest-environment jsdom
/** "Write new slides": an idea goes to the script source, and the studio opens with one slide per scene. */
import 'fake-indexeddb/auto';
import { FRAME_SIZE, type Project, type ProviderAdapter, type Scene, type TextElement } from '@openheygen/contracts';
import { avatarBox, openStore, type StudioStore } from '@openheygen/studio-core';
import { act } from 'react';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Root } from '../../root.tsx';
import { AppProvider } from '../../services.tsx';
import { setUpBrowser } from '../../test/browser.ts';

const fake = vi.hoisted(() => ({ asked: [] as Array<{ instruction: string }>, scenes: [] as string[], wait: null as Promise<void> | null }));
vi.mock('@openheygen/providers', async (load) => {
  const real = await load<typeof import('@openheygen/providers')>();
  const writer: ProviderAdapter = {
    manifest: { id: 'writer', name: 'Writer', tagline: 'Test source.', location: 'remote', stages: ['script'], worksInBrowser: true, dataSent: 'Your brief.', credentials: [{ key: 'apiKey', label: 'API key', secret: true, required: true }] },
    check: async () => ({ ok: true, message: 'Works.' }),
    script: { write: async (request) => { fake.asked.push(request); await fake.wait; return { scenes: fake.scenes }; } },
  };
  const providers = [...real.providers, writer];
  return { ...real, providers, getProvider: (id: string) => providers.find((p) => p.manifest.id === id) };
});

let store: StudioStore; let root: ReactRoot; let n = 0;
beforeEach(async () => {
  setUpBrowser(); localStorage.clear(); sessionStorage.clear(); document.body.innerHTML = '<div id="root"></div>';
  Object.assign(fake, { asked: [], scenes: [], wait: null }); store = await openStore(`slides-${n++}`);
});
afterEach(async () => { await act(async () => root.unmount()); });

async function open(hash: string): Promise<void> {
  location.hash = hash; root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<AppProvider store={store}><Root /></AppProvider>));
}
const tick = () => act(async () => { await new Promise((r) => { setTimeout(r, 10); }); });
async function until<T>(what: string, find: () => T | null | undefined | false | Promise<T | null | undefined | false>): Promise<T> {
  for (let i = 0; i < 300; i++) { const hit = await find(); if (hit) return hit; await tick(); }
  throw new Error(`Never found: ${what} on ${location.hash}. On screen: ${document.body.textContent?.slice(0, 1000)}`);
}
const button = (name: string) => until(`button ${name}`, () => [...document.querySelectorAll('button')].find((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim() === name));
const press = async (name: string) => { const b = await button(name); expect(b.disabled).toBe(false); await act(async () => b.click()); };
const field = () => until('the text box for the idea', () => document.querySelector<HTMLTextAreaElement>('main textarea'));
async function type(e: HTMLTextAreaElement, value: string): Promise<void> {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(e, value); e.dispatchEvent(new Event('input', { bubbles: true })); });
}
/** Presses the "Write new slides" card, unless the form is already open. */
async function openForm(): Promise<HTMLTextAreaElement> {
  await until('the slides page', () => document.querySelector('main h1'));
  if (!document.querySelector('main textarea')) {
    const card = await until('the card', () => [...document.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Write new slides')));
    await act(async () => card.click());
  }
  return field();
}
const useWriter = () => { localStorage.setItem('ov.settings', JSON.stringify({ sources: { script: 'writer' } })); sessionStorage.setItem('ov.keys.writer', '{"apiKey":"k"}'); };

/** The whole way from the page to the saved project. */
async function writeSlides(scenes: string[]): Promise<Project> {
  useWriter(); fake.scenes = scenes; await open('#/slides');
  await type(await openForm(), 'How to make tea.'); await press('Write slides');
  const project = await until('the saved project', async () => (await store.projects.list())[0]);
  await until('the studio', () => location.hash === `#/studio/${project.id}` && document.querySelector('textarea.ed-text'));
  return project;
}
const texts = (scene: Scene) => scene.elements.filter((e): e is TextElement => e.type === 'text').sort((a, b) => a.y - b.y);
/** The title has no end punctuation. Points may keep theirs, or start with a bullet mark. */
const slide = (scene: Scene) => { const [title, ...points] = texts(scene).map((e) => e.text); return { title, points: points.map((p) => p.replace(/^[•–-]\s*/, '').replace(/[.。]$/, '')) }; };

test('an idea goes to the script source once, and the studio opens with a title, points and a shape on each scene', async () => {
  const first = 'Boil the water. Use fresh water. Wait for the bubbles.'; const second = 'Steep the leaves. Add one spoon. Wait three minutes. Then pour.';
  const project = await writeSlides([` ${first} `, '  ', second]);
  expect(fake.asked).toHaveLength(1); expect(fake.asked[0]!.instruction).toContain('How to make tea.'); expect(fake.asked[0]!.instruction).toMatch(/slide/i);
  expect(await store.projects.list()).toHaveLength(1); expect(project.aspect).toBe('16:9');
  expect(project.scenes.map((s) => s.script)).toEqual([first, second]);
  expect(project.scenes.map(slide)).toEqual([
    { title: 'Boil the water', points: ['Use fresh water', 'Wait for the bubbles'] },
    { title: 'Steep the leaves', points: ['Add one spoon', 'Wait three minutes', 'Then pour'] },
  ]);
  for (const scene of project.scenes) {
    expect(scene.background.kind).toBe('color'); expect(scene.elements.some((e) => e.type === 'shape')).toBe(true);
    const [title, ...points] = texts(scene); for (const point of points) expect(title!.size).toBeGreaterThan(point.size);
  }
});

test('a single sentence gives a title only, more than four points are cut from the slide but not from the script, and Japanese splits into sentences', async () => {
  const scripts = ['Only one sentence here.', 'Title. One. Two. Three. Four. Five. Six.', '朝の準備。お湯を沸かします。茶葉を入れます。'];
  const project = await writeSlides(scripts);
  expect(project.scenes.map((s) => s.script)).toEqual(scripts);
  expect(project.scenes.map(slide)).toEqual([
    { title: 'Only one sentence here', points: [] },
    { title: 'Title', points: ['One', 'Two', 'Three', 'Four'] },
    { title: '朝の準備', points: ['お湯を沸かします', '茶葉を入れます'] },
  ]);
});

test('the full stop of a title, an initial, "e.g." or "No. 1" does not end a sentence, but the answer "No." does', async () => {
  const project = await writeSlides([
    'Meet Dr. Smith today. He knows tea.',
    'Books by J. K. Rowling. They sell well.',
    'Tools help, e.g. Hammers. Use them.',
    'Meet the No. 1 Team. They win.',
    'Is it safe? No. We must act.',
  ]);
  expect(project.scenes.map(slide)).toEqual([
    { title: 'Meet Dr. Smith today', points: ['He knows tea'] },
    { title: 'Books by J. K. Rowling', points: ['They sell well'] },
    { title: 'Tools help, e.g. Hammers', points: ['Use them'] },
    { title: 'Meet the No. 1 Team', points: ['They win'] },
    { title: 'Is it safe', points: ['No', 'We must act'] },
  ]);
});

test('slide elements stay inside the frame, and text stays clear of the round avatar, the captions and the AI label', async () => {
  const project = await writeSlides(['A rather long opening sentence that has to work as the title of this slide. The first point is also quite long, so that it needs room. Second point. Third point. Fourth point.']);
  const frame = FRAME_SIZE['16:9'];
  for (const scene of project.scenes) {
    for (const e of scene.elements) {
      expect(Math.min(e.x, e.y), e.name).toBeGreaterThanOrEqual(0); expect(Math.min(e.w, e.h), e.name).toBeGreaterThan(0);
      expect(e.x + e.w, e.name).toBeLessThanOrEqual(1.0001); expect(e.y + e.h, e.name).toBeLessThanOrEqual(1.0001);
    }
    expect(scene.layout.mode).toBe('circle'); const avatar = avatarBox(scene.layout, frame);
    expect(texts(scene)).toHaveLength(5);
    for (const e of texts(scene)) {
      expect((e.x + e.w) * frame.width, `${e.text}: avatar`).toBeLessThanOrEqual(avatar.x + 1);
      // Two lines of captions reach about 0.09 of the height above their middle.
      expect(e.y + e.h, `${e.text}: captions`).toBeLessThanOrEqual(project.captions.y - 0.09);
      // The AI label covers the top-left corner, about 0.13 wide and 0.08 high.
      expect(e.x >= 0.13 || e.y >= 0.08, `${e.text}: AI label`).toBe(true);
    }
  }
});

test('without a script source the page links to the settings, keeps "Write slides" off and sends nothing', async () => {
  await open('#/slides'); await type(await openForm(), 'How to make tea.');
  expect(document.querySelector('main a[href="#/settings?stage=script"]')).not.toBeNull();
  const write = await button('Write slides'); expect(write.disabled).toBe(true); await act(async () => write.click()); await tick();
  expect(fake.asked).toEqual([]); expect(await store.projects.list()).toEqual([]);
});

test('an empty answer is an error, the idea stays and no project is saved', async () => {
  useWriter(); fake.scenes = ['  ', '']; await open('#/slides'); await type(await openForm(), 'Something.'); await press('Write slides');
  expect((await until('the error', () => document.querySelector('main [role=alert]'))).textContent).toMatch(/detail/i);
  expect((await field()).value).toBe('Something.'); expect(location.hash).toBe('#/slides'); expect(await store.projects.list()).toEqual([]);
});

test('cancelling while the slides are written saves nothing and keeps the idea', async () => {
  let answer = () => {}; fake.wait = new Promise<void>((r) => { answer = r; });
  useWriter(); fake.scenes = ['Too late.']; await open('#/slides'); await type(await openForm(), 'Something.'); await press('Write slides');
  await until('the request', () => fake.asked.length); await press('Cancel');
  await act(async () => answer()); await tick(); await tick();
  expect(await store.projects.list()).toEqual([]); expect(location.hash).toBe('#/slides'); expect((await field()).value).toBe('Something.');
});

test('the form says what is sent, the idea survives a visit to the settings, and it is cleared once the slides open', async () => {
  useWriter(); fake.scenes = ['Written.']; await open('#/slides'); await type(await openForm(), 'Keep me.');
  expect(document.querySelector('main')!.textContent).toContain('Uses Writer. Your brief. This may be charged');
  await act(async () => { location.hash = '#/settings?stage=script'; }); await until('the settings', () => !document.querySelector('.sl-way'));
  await act(async () => { location.hash = '#/slides'; }); await until('the slides page', () => document.querySelector('.sl-way'));
  expect((await openForm()).value).toBe('Keep me.'); await press('Write slides'); await until('the studio', () => document.querySelector('textarea.ed-text'));
  await act(async () => { location.hash = '#/slides'; }); await until('the slides page', () => document.querySelector('.sl-way'));
  expect((await openForm()).value).toBe('');
});

test('the page says that slides come from an idea or pasted text, not from a file, and only the upload is still a stub', async () => {
  await open('#/slides'); await until('the page', () => document.querySelector('.sl-way'));
  const main = document.querySelector('main')!;
  expect(main.textContent).toMatch(/pasted text/i); expect(main.textContent).not.toContain('an idea or a document');
  expect([...main.querySelectorAll<HTMLElement>('[data-stub]')].map((e) => e.dataset.stub)).toEqual(['slides-file']);
  expect(main.querySelector('.stub-banner')).toBeNull();
});
