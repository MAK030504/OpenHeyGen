/** Resume a view without adding edits to the project or sharing it when the project is exported. */
import type { Project } from '@openheygen/contracts';
import { sceneDuration } from '@openheygen/studio-core';
import { localValue, type Item } from '../pages/common/local.ts';
import type { View } from './context.tsx';
import { clamp } from './geometry.ts';
import { AVATAR } from './state.ts';
import { tools } from './tools.ts';

export const PREVIEW_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const MIN_ZOOM = 0.25, MAX_ZOOM = 2;
function number(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function readPosition(project: Project, raw: unknown) {
  const data: Item = raw && typeof raw === 'object' ? raw as Item : {};
  const selected = project.scenes.find(s => s.id === data.sceneId);
  const scene = selected ?? project.scenes[0]!;
  const elementId = !selected ? null : data.elementId === AVATAR && scene.avatarId
    ? AVATAR : scene.elements.find(e => e.id === data.elementId)?.id ?? null;
  const tool = tools.find(t => t.id === data.tool)?.id ?? null;
  const view: View = data.view === 'tools' || data.view === 'canvas' ? data.view : 'script';
  const zoom = number(data.zoom, 0);
  const rate = number(data.rate, 1);
  return {
    sceneId: scene.id, elementId,
    time: selected ? clamp(number(data.time, 0), 0, sceneDuration(scene)) : 0,
    volume: clamp(number(data.volume, 1), 0, 1), rate: PREVIEW_RATES.includes(rate) ? rate : 1,
    zoom: zoom >= MIN_ZOOM && zoom <= MAX_ZOOM ? zoom : null,
    x: clamp(number(data.x, .5), 0, 1), y: clamp(number(data.y, .5), 0, 1),
    open: data.open !== false, view, tool,
    page: tool && typeof data.page === 'string' && /^[a-z-]{1,40}$/.test(data.page) ? data.page : null,
  };
}

export function positionFor(project: Project) {
  const storage = localValue('ov.studio.view.' + project.id, raw => readPosition(project, raw));
  let initial;
  try { initial = storage.get(); } catch { initial = readPosition(project, null); }
  const latest = { ...initial };
  return {
    initial,
    update(patch: Partial<typeof latest>) { Object.assign(latest, patch); },
    save() { storage.set(latest); },
  };
}

export type Position = ReturnType<typeof positionFor>;
