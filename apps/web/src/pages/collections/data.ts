/** Collections are lists of exported videos, kept in this browser. */
import type { ExportedVideo } from '@openheygen/contracts';

export interface Collection { id: string; name: string; videoIds: string[] }
const KEY = 'ov.collections';

export function loadCollections(): Collection[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((c): c is Collection => typeof c?.id === 'string' && typeof c.name === 'string' && Array.isArray(c.videoIds)) : [];
  } catch { return []; }
}
export const saveCollections = (all: Collection[]): void => localStorage.setItem(KEY, JSON.stringify(all));

/** Adds to the collection with this id, or makes a new one. A video is listed once. */
export function addVideos(all: Collection[], to: { id: string } | { name: string }, videoIds: string[]): { all: Collection[]; id: string } {
  const found = 'id' in to ? all.find((c) => c.id === to.id) : undefined;
  const target = found ?? { id: crypto.randomUUID(), name: ('name' in to && to.name.trim()) || 'My collection', videoIds: [] };
  const next = { ...target, videoIds: [...new Set([...target.videoIds, ...videoIds])] };
  return { id: next.id, all: found ? all.map((c) => (c === found ? next : c)) : [...all, next] };
}
export function move(ids: string[], at: number, by: -1 | 1): string[] {
  const next = [...ids]; const to = at + by;
  if (to < 0 || to >= next.length) return next;
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}
/** The newest export of each project. A project that was never exported has none. */
export function latestExports(videos: ExportedVideo[], projectIds: string[]): string[] {
  const newest = [...videos].sort((a, b) => b.createdAt - a.createdAt);
  return projectIds.flatMap((p) => newest.find((v) => v.projectId === p)?.id ?? []);
}

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** One web page with the videos inside. It has no script. */
export function galleryPage(name: string, videos: Array<{ title: string; data: string }>): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(name)}</title>
<style>body{margin:0 auto;max-width:960px;padding:24px 16px;font:16px/1.4 system-ui,sans-serif;background:#111;color:#fff}ul{list-style:none;padding:0;display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}video{width:100%;max-height:70vh;border-radius:12px;background:#000}h2{font-size:16px;margin:8px 0 0}</style></head>
<body><h1>${escapeHtml(name)}</h1><ul>
${videos.map((v) => `<li><video controls playsinline preload="metadata" src="${escapeHtml(v.data)}"></video><h2>${escapeHtml(v.title)}</h2></li>`).join('\n')}
</ul></body></html>`;
}
