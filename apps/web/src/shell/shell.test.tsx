// @vitest-environment jsdom
/** The frame, home, the avatar page and the app list, with real storage. */
import { screenPath, screens } from '../pages/platform/routes.ts';
import 'fake-indexeddb/auto';
import { createProject, openStore, type StudioStore } from '@openheygen/studio-core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { features, sections } from '../features.ts';
import { apps, featured, groups } from '../pages/apps/apps-data.ts';
import { groupByDate } from '../pages/home/groups.ts';
import { AppProvider } from '../services.tsx';
import { loadSettings, saveSettings } from '../settings.ts';
import { setUpBrowser } from '../test/browser.ts';
import { App } from './app.tsx';

let store: StudioStore; let root: Root; let n = 0;
beforeEach(async () => { setUpBrowser(); localStorage.clear(); sessionStorage.clear(); document.body.innerHTML = '<div id="root"></div>'; store = await openStore(`shell-${n++}`); });
afterEach(async () => { await act(async () => root.unmount()); });

async function open(path: string): Promise<void> {
  location.hash = `#/${path}`; root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<AppProvider store={store}><App /></AppProvider>));
}
async function until<T>(what: string, find: () => T | null | undefined | false | Promise<T | null | undefined | false>): Promise<T> {
  for (let i = 0; i < 400; i++) { const hit = await find(); if (hit) return hit; await act(async () => { await new Promise((r) => { setTimeout(r, 10); }); }); }
  throw new Error(`Never found: ${what}. On screen: ${document.body.textContent?.slice(0, 1000)}`);
}
const nameOf = (e: Element) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim();
const named = (css: string, name: string) => until(`${css} ${name}`, () => [...document.querySelectorAll<HTMLElement>(css)].find((e) => nameOf(e) === name));
const press = async (name: string) => { const b = await named('button', name); expect((b as HTMLButtonElement).disabled).toBe(false); await act(async () => b.click()); };
const addAvatar = async () => {
  const photo = await store.addAsset({ kind: 'image', name: 'p', blob: new Blob(['photo'], { type: 'image/png' }) });
  await store.avatars.put({ id: 'a', name: 'Ada', photoAssetId: photo.id, consent: { basis: 'self', attestedAt: 1 }, createdAt: 1 });
};
const step = () => until('the next step', () => document.querySelector('[aria-current=step] h2')?.textContent);

test('home leads through the steps, using what is really there', async () => {
  await open('home'); expect(await step()).toBe('Choose your presenter');
  expect(document.body.textContent).toContain('Add an avatar first');
  await act(addAvatar); await until('step 2', async () => (await step()) === 'Listen and pick a voice');
  expect(document.body.textContent).not.toContain('Add an avatar first');
  await press('Create new video'); await press('Open the studio'); await until('the studio', () => location.hash.startsWith('#/studio/'));
  expect(await store.projects.list()).toHaveLength(1);
});

test('after the first video, home starts from a script and lists recent projects by date', async () => {
  localStorage.setItem('ov.settings', JSON.stringify({ sources: { voice: 'local-runner' } })); sessionStorage.setItem('ov.keys.local-runner', JSON.stringify({ token: 'test' }));
  await addAvatar(); await store.projects.put({ ...createProject('16:9', 'Old one'), updatedAt: Date.now() - 10 * 86_400_000 }); await store.projects.put(createProject('16:9', 'New one'));
  await open('home'); await named('.sh-panel h2', 'Home'); await until('both projects', () => document.querySelectorAll('.sh-recent').length === 2);
  expect([...document.querySelectorAll('.sh-group h3')].map((h) => h.textContent)).toEqual(['Today', 'Previous 30 days']);
  await until('the avatar', () => document.querySelector('.hm-chip')?.textContent?.includes('Ada'));
  const box = document.querySelector<HTMLTextAreaElement>('.hm-box textarea')!; expect((await named('button', 'Start video') as HTMLButtonElement).disabled).toBe(true);
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'One.\n\nTwo.'); box.dispatchEvent(new Event('input', { bubbles: true })); });
  await press('Start video'); const made = await until('the project', async () => (await store.projects.list()).find((p) => p.title === 'One'));
  expect(made.scenes).toMatchObject([{ script: 'One.', avatarId: 'a' }, { script: 'Two.', avatarId: 'a' }]);
});

test('older projects are grouped by month, with the year when it is not this one', () => {
  const now = new Date(2026, 6, 15, 12).getTime(); const at = (y: number, m: number, d: number) => ({ updatedAt: new Date(y, m, d, 9).getTime() });
  expect(groupByDate([at(2026, 6, 15), at(2026, 6, 14), at(2026, 6, 1), at(2026, 4, 3), at(2025, 4, 3)], now).map((g) => [g.title, g.items.length])).toEqual([['Today', 1], ['Previous 30 days', 2], ['May', 1], ['May 2025', 1]]);
});

test('contributors can outline every unfinished part', async () => {
  await open('home'); await press('Preferences'); const mark = await until('the switch', () => document.querySelector<HTMLInputElement>('.sh-switch input'));
  await act(async () => mark.click()); expect(document.documentElement.hasAttribute('data-show-stubs')).toBe(true); expect(localStorage.getItem('ov.marks')).toBe('1');
  await act(async () => mark.click()); expect(document.documentElement.hasAttribute('data-show-stubs')).toBe(false);
});

test('the script box starts a project with the script, the avatar and the shape', async () => {
  await addAvatar(); await open('avatar');
  const box = await until('the script box', () => document.querySelector<HTMLTextAreaElement>('.av-card textarea')); expect((await named('button', 'Generate') as HTMLButtonElement).disabled).toBe(true);
  await until('the avatar', () => document.querySelector('.av-face'));
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'First scene.\n\nSecond scene.'); box.dispatchEvent(new Event('input', { bubbles: true })); });
  await press('Video shape: Landscape'); await press('Portrait'); await press('Generate');
  const made = await until('a project', async () => (await store.projects.list())[0]);
  expect(made).toMatchObject({ title: 'First scene', aspect: '9:16', scenes: [{ script: 'First scene.', avatarId: 'a' }, { script: 'Second scene.', avatarId: 'a' }] });
});

test('without a script source the avatar page says so and leaves the length alone', async () => {
  await open('avatar'); await named('.av-info span', 'Enhancing needs a script source'); await press('Length: auto'); expect((await named('button', 'Custom') as HTMLButtonElement).disabled).toBe(true);
  await press('Add an avatar or a file'); await press('Avatar'); await named('dialog h2', 'Choose Avatar'); await named('h3', 'Make your first avatar'); await press('Add a portrait'); await until('the form', () => document.querySelector('dialog[open] form')); expect(document.querySelector('form form')).toBeNull();
});

test('the second panel can be folded, stays folded, and comes back', async () => {
  await open('avatars'); await named('.sh-panel a', 'Voices'); await press('Hide the Manage Avatars menu');
  // It stays in the page to fade out, but nothing in it can be reached.
  expect(document.querySelector('.sh-panel')?.hasAttribute('inert')).toBe(true); expect(localStorage.getItem('ov.sidebar')).toBe('1');
  await press('Show the Manage Avatars menu'); expect(document.querySelector('.sh-panel')?.hasAttribute('inert')).toBe(false); expect(localStorage.getItem('ov.sidebar')).toBe('0');
});

test('the assistant suggests tools and creates a separate portrait project', async () => {
  await store.projects.put(createProject('16:9','Tour')); await open('home'); expect(document.querySelector('.sh-vee a')).toBeNull(); await press('Ask Vee');
  const links = await until('its rows', () => { const all = [...document.querySelectorAll('.sh-vee li a')]; return all.length > 0 && all; }); for (const a of links) expect(features.map((f) => f.page)).toContain(/^#\/(\w+)/.exec(a.getAttribute('href')!)?.[1]);
  const box = document.querySelector('.sh-vee input')!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, 'Make a tall video'); box.dispatchEvent(new Event('input', {bubbles:true})); });
  await press('Send'); await press('Create portrait copy');
  const copy = await until('portrait',async () => (await store.projects.list()).find(p => p.aspect === '9:16'));
  expect(copy.title).toBe('Copy of Tour'); expect(await store.projects.list()).toHaveLength(2);
});

test('every app opens something that exists', async () => {
  const pages = features.map((f) => f.page); const items = Object.values(apps); const tools = Object.keys(screens).map(screenPath);
  for (const { href } of items) if (href) expect([...pages, ...tools]).toContain(/^#\/(tool|platform)\b/.test(href) ? href.split('?')[0] : /^#\/(\w+)/.exec(href)?.[1]);
  expect(sections.every((s) => pages.includes(s.page))).toBe(true); expect(featured.every((id) => apps[id])).toBe(true); expect(Object.keys(apps).every((id) => groups.some((g) => g.all.includes(id as never)))).toBe(true);
  await open('apps'); await named('button', 'All Apps'); expect(document.querySelectorAll('.ap-create li')).toHaveLength(7); expect(document.querySelectorAll('.ap-edit li')).toHaveLength(3);
  await press('Interactive'); expect(document.querySelectorAll('.ap-group li')).toHaveLength(2); expect(document.querySelector('.ap-featured')).toBeNull();
  await press('Create'); await press('Try Scene editor'); await until('the studio', () => location.hash.startsWith('#/studio/'));
});

test('light is the look until someone chooses another one', () => {
  expect(loadSettings().theme).toBe('light');
  // The first versions saved 'system' without asking.
  localStorage.setItem('ov.settings', JSON.stringify({ theme: 'system' })); expect(loadSettings().theme).toBe('light');
  for (const theme of ['system', 'dark'] as const) { saveSettings({ ...loadSettings(), theme }); expect(loadSettings().theme).toBe(theme); }
});


test('Spanish workspace navigation, app search, recovery and retained selection', async () => {
  saveSettings({...loadSettings(),language:'es'});
  await open('apps');
  await named('h1','Biblioteca de apps');
  await named('.sh-rail a','Inicio');
  expect(document.documentElement.lang).toBe('es');
  await press('Interactivo');
  await named('.ap-group a','Probar Opciones del público');
  const field = document.querySelector<HTMLInputElement>('input[aria-label="Buscar apps"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,'tarjeta');
    field.dispatchEvent(new Event('input',{bubbles:true}));
  });
  expect(document.querySelectorAll('.ap-group li')).toHaveLength(1);
  expect(history.state.catalog).toMatchObject({group:'interactive',query:'tarjeta'});
  expect(document.querySelector('.ap-group a')?.getAttribute('href')).toBe('#/card');
  await act(async () => { location.hash = '#/missing-destination'; });
  await named('main a','Ir al inicio');
  expect(loadSettings().language).toBe('es');
});
