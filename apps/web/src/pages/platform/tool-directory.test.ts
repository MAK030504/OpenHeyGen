import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseRoute } from '../../router.ts';
import { features } from '../../features.ts';
import { publicScreen, screenPath, screens } from './routes.ts';
import { findTools } from './tool-directory.ts';

test('all video editors have working routes, original artwork and direct links', () => {
  const tools = findTools('', 'All');
  const links = tools.map(t => t.href);
  expect(new Set(links).size).toBe(tools.length);
  for (const { href, picture } of tools) {
    const { page, id } = parseRoute(href);
    expect(publicScreen(page, id) || features.some(f => f.page === page), href).toBeTruthy();
    expect(existsSync('apps/web/public/showcase/' + picture + '.avif')).toBe(true);
  }
  for (const key of Object.keys(screens)) {
    const { page, id } = parseRoute(screenPath(key));
    expect(publicScreen(page, id)).toBe(key);
    if (screenPath(key).startsWith('#/tool/')) expect(links).toContain(screenPath(key));
  }
  expect(parseRoute('#/tool/ai-podcast-generator').page).toBe('podcast');
  expect(parseRoute('#/tool/powerpoint-to-video?import=1').page).toBe('slides');
  expect(parseRoute('#/platform/templates').query.get('tab')).toBe('recommended');
  expect(parseRoute('#/translate/ai-dubbing')).toMatchObject({ page: 'translate', id: 'ai-dubbing' });
  for (const retired of ['pricing', 'enterprise', 'research']) expect(publicScreen('platform', retired)).toBeUndefined();
});

test('search follows familiar names, file formats and category limits', () => {
  expect(findTools('pptx', 'Create a video')[0]?.href).toBe('#/tool/powerpoint-to-video');
  expect(findTools('captons', 'Edit a recording').some(t => t.href.endsWith('ai-captions'))).toBe(true);
  expect(findTools('face swap', 'Faces and voices')[0]?.href).toBe('#/tool/face-swap-video');
  expect(findTools('pptx', 'Publish')).toEqual([]);
});
