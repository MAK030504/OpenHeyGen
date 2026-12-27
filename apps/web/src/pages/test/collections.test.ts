import type { ExportedVideo } from '@openheygen/contracts';
import { expect, test } from 'vitest';
import { addVideos, galleryPage, latestExports, move } from '../collections/data.ts';

test('adding makes a collection once and lists a video once', () => {
  const first = addVideos([], { name: ' Launch ' }, ['a', 'b']);
  const again = addVideos(first.all, { id: first.id }, ['b', 'c']);
  expect(again.all).toEqual([{ id: first.id, name: 'Launch', videoIds: ['a', 'b', 'c'] }]);
  expect(move(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
  expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
});

test('a project gives its newest video, and one never exported gives none', () => {
  const video = (id: string, projectId: string, createdAt: number) => ({ id, projectId, createdAt }) as ExportedVideo;
  expect(latestExports([video('old', 'p', 1), video('new', 'p', 2)], ['p', 'q'])).toEqual(['new']);
});

test('names cannot become markup on the shared page', () => {
  const html = galleryPage('<script>', [{ title: '"><img onerror=x>', data: 'data:video/mp4;base64,AA==' }]);
  expect(html).not.toMatch(/<script|<img/);
});
