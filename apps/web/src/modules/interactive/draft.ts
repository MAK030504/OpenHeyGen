/** What is being built, kept in this browser so that leaving the page loses nothing. */
export interface DraftScreen { key: string; exportId: string; name: string; choices: Array<{ label: string; to: string }> }
export interface Draft { title: string; screens: DraftScreen[] }
const KEY = 'ov.interactive';

export function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '') as Draft;
    if (typeof d.title === 'string' && Array.isArray(d.screens) && d.screens.every((s) => typeof s.key === 'string' && Array.isArray(s.choices))) return d;
  } catch { /* nothing saved, or damaged */ }
  return { title: '', screens: [] };
}
export const saveDraft = (d: Draft): void => localStorage.setItem(KEY, JSON.stringify(d));

export function removeScreen(d: Draft, key: string): Draft {
  return { ...d, screens: d.screens.filter((s) => s.key !== key).map((s) => ({ ...s, choices: s.choices.filter((c) => c.to !== key) })) };
}
/** Plain words for what still has to be done, or null when the page can be made. */
export function problem(d: Draft, videoIds: ReadonlySet<string>): string | null {
  if (!d.screens.length) return 'Add the video that plays first.';
  const gone = d.screens.find((s) => !videoIds.has(s.exportId));
  if (gone) return `The video of "${gone.name}" was deleted. Remove that screen.`;
  if (d.screens.some((s) => s.choices.some((c) => !c.label.trim()))) return 'Give every button a label.';
  if (!d.screens.some((s) => s.choices.length)) return 'Add at least one button.';
  const reached = new Set([d.screens[0]!.key]);
  for (const key of reached) for (const c of d.screens.find((s) => s.key === key)?.choices ?? []) reached.add(c.to);
  const lost = d.screens.find((s) => !reached.has(s.key));
  return lost ? `No button leads to "${lost.name}".` : null;
}
