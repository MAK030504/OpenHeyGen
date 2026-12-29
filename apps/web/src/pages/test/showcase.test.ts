import 'fake-indexeddb/auto';
import { existsSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { exampleRows, openStoryboard, SHOWCASE } from '../landing/showcase.ts';

afterEach(() => vi.restoreAllMocks());

test.each(SHOWCASE)('$label has matching local art and three editable scenes', async item => {
  const store = await openStore('example-' + item.id);
  expect(existsSync('apps/web/public/' + item.image)).toBe(true);
  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Blob(['image'], { type: 'image/jpeg' })));
  const rows = exampleRows(item);
  expect(rows).toHaveLength(3);
  const stop = new AbortController();
  const done = Error('review before saving');
  await expect(openStoryboard(store, { aspect: item.aspect }, rows, [], stop.signal, project => {
    expect(project.aspect).toBe(item.aspect);
    const images = new Set(project.scenes.map(scene => scene.background.kind === 'image' && scene.background.assetId));
    expect(images.size).toBe(1);
    expect(images.has(false)).toBe(false);
    expect(project.scenes.map(s => s.script)).toEqual(item.scenes.map(([, words])=>words));
    for (const [index, scene] of project.scenes.entries()) {
      expect(scene.script).not.toContain('[');
      expect(scene.elements[0]).toMatchObject({ type: 'text', text: item.scenes[index]![0] });
    }
    throw done;
  })).rejects.toBe(done);
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith(item.image, { signal: stop.signal });
  expect(await store.assets.list()).toEqual([]);
});

test('a missing example never saves an empty project or a broken image', async () => {
  const store = await openStore('missing-example');
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('fallback', {headers:{'Content-Type':'text/html'}}));
  await expect(openStoryboard(store, {}, exampleRows(SHOWCASE[0]!), [], new AbortController().signal, () => {})).rejects.toThrow('example picture');
  expect(await store.projects.list()).toEqual([]);
  expect(await store.assets.list()).toEqual([]);
});
