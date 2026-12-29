// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, expect, test } from 'vitest';
import { setUpBrowser } from '../../test/browser.ts';
import { clearToolDrafts, useToolDraft } from './tool-draft.ts';

type Doc = { label: string; time: number; media?: Blob };
beforeEach(async () => { setUpBrowser(); await clearToolDrafts(); });

async function open(id = 'test') {
  const root = createRoot(document.createElement('div'));
  let draft!: ReturnType<typeof useToolDraft<Doc>>;
  function Tool() {
    draft = useToolDraft<Doc>(id, { label: '', time: 0 });
    return null;
  }
  await act(async () => root.render(<Tool />));
  for (let i = 0; !draft.ready && i < 100; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)); });
  expect(draft.ready).toBe(true);
  return { get doc() { return draft; }, close: () => act(() => root.unmount()) };
}

test('undo, scrub, redo and save restore the actual media and exact position', async () => {
  const first = await open();
  const media = new Blob(['first take'], { type: 'audio/wav' });
  act(() => {
    first.doc.set({ label: 'one', media, time: 0 });
    first.doc.set(d => ({ ...d, label: 'two' }));
  });
  act(() => first.doc.undo());
  expect(first.doc.value.label).toBe('one');
  act(() => first.doc.replace(d => ({ ...d, time: 3 })));
  expect(first.doc.canRedo).toBe(true);
  act(() => first.doc.redo());
  await act(async () => { expect(await first.doc.save({ ...first.doc.value, time: 4.25 })).toBe(true); });
  expect(first.doc.saved).toBe(true);
  await first.close();
  const again = await open();
  expect(again.doc.value).toMatchObject({ label: 'two', time: 4.25 });
  expect(await again.doc.value.media?.text()).toBe('first take');
  expect(again.doc.canUndo).toBe(false);
  await act(async () => again.doc.clear());
  expect(again.doc.value.media).toBeUndefined();
  await again.close();
  const empty = await open();
  expect(empty.doc.value.label).toBe('');
  await empty.close();
});

test('a stale tab cannot overwrite newer work, and erase removes the saved copy', async () => {
  const one = await open(), two = await open();
  await act(async () => { expect(await one.doc.save({ label: 'first', time: 0 })).toBe(true); });
  await act(async () => { expect(await two.doc.save({ label: 'second', time: 0 })).toBe(false); });
  expect(two.doc.error).toMatch(/another tab/i);
  expect(two.doc.saved).toBe(false);
  await one.close(); await two.close();
  const latest = await open();
  expect(latest.doc.value.label).toBe('first');
  await latest.close();
  await clearToolDrafts();
  const empty = await open();
  expect(empty.doc.value.label).toBe('');
  await empty.close();
});
