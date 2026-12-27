import { expect, test } from 'vitest';
import { problem, removeScreen, type Draft } from './draft.ts';
import { playerPage } from './page.ts';

const draft: Draft = { title: 'T', screens: [
  { key: 'a', exportId: '1', name: 'Intro', choices: [{ label: 'More', to: 'b' }] },
  { key: 'b', exportId: '2', name: 'Detail', choices: [] },
] };

test('says what is still missing', () => {
  const videos = new Set(['1', '2']);
  expect(problem(draft, videos)).toBeNull();
  expect(problem({ title: '', screens: [] }, videos)).toMatch(/plays first/);
  expect(problem(draft, new Set(['1']))).toMatch(/was deleted/);
  expect(problem({ ...draft, screens: [{ ...draft.screens[0]!, choices: [{ label: ' ', to: 'b' }] }, draft.screens[1]!] }, videos)).toMatch(/label/);
  expect(problem({ ...draft, screens: [...draft.screens, { key: 'c', exportId: '1', name: 'Alone', choices: [] }] }, videos)).toMatch(/No button leads to "Alone"/);
});

test('removing a screen removes the buttons that led to it', () => {
  expect(removeScreen(draft, 'b').screens).toEqual([{ ...draft.screens[0], choices: [] }]);
});

test('names and labels cannot become markup in the page', () => {
  const html = playerPage('<img src=x>', [{ name: '</script><script>alert(1)</script>', video: 'data:video/mp4;base64,AA==', choices: [] }]);
  expect(html).not.toContain('<img src=x>');
  expect(html).not.toContain('<script>alert(1)');
  expect(html.match(/<\/script>/g)).toHaveLength(2);
});
