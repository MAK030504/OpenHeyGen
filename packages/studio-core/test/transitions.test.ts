import type { Project, SceneTransition } from '@openheygen/contracts';
import { describe, expect, test } from 'vitest';
import { drawFrame, drawTransitionFrame } from '../src/compose.ts';
import { createProject, createScene } from '../src/project.ts';
import { buildTimeline } from '../src/timeline.ts';
import { blendScenes, transitionAt, transitionInto } from '../src/transitions.ts';

const project = (transition?: SceneTransition, seconds = 4): Project => ({ ...createProject(), scenes: [1, 2, 3].map((n) => ({ ...createScene(), id: `s${n}`, silentDurationSec: seconds, ...(transition && { transition }) })) });
const fade: SceneTransition = { kind: 'fade', ms: 1000 };

describe('when a transition plays', () => {
  test('over the start of a scene, never the first one', () => {
    const p = project(fade);
    expect(transitionInto(p, 0)).toBeNull(); expect(transitionInto(p, 1)).toEqual({ kind: 'fade', seconds: 1 }); expect(transitionInto(project(), 1)).toBeNull(); expect(transitionInto(p, 9)).toBeNull();
    expect(transitionAt(p, 1, 0)!.progress).toBe(0); expect(transitionAt(p, 1, 0.5)!.progress).toBe(0.5); expect(transitionAt(p, 1, 0.999)!.progress).toBeCloseTo(1); expect(transitionAt(p, 1, 1)).toBeNull();
  });
  test('takes at most half of a short scene, and never changes the length of the video', () => {
    expect(transitionInto(project(fade, 1), 1)).toEqual({ kind: 'fade', seconds: 0.5 });
    expect(buildTimeline(project(fade))).toEqual(buildTimeline(project()));
  });
  test('a scene that viewers can jump to starts with a cut', () => {
    const jump = (from: number, url?: string) => { const p = project(fade); p.scenes[from]!.interactions = [{ label: 'Go', target: 's3', ...(url && { url }) }]; return [transitionInto(p, 1) !== null, transitionInto(p, 2) !== null]; };
    expect(jump(0)).toEqual([true, false]);
    // From the scene right before it, and for a link to another page, nothing is skipped.
    expect(jump(1)).toEqual([true, true]); expect(jump(0, 'https://example.com')).toEqual([true, true]);
  });
});

/** Names what is painted, in order, with the opacity and place. */
function recorder() {
  const calls: unknown[][] = []; const stack: Record<string, unknown>[] = [];
  const state: Record<string, unknown> = { canvas: { name: 'new', width: 1280, height: 720 }, globalAlpha: 1, fillStyle: '', font: '' };
  const ctx = new Proxy(state, { get: (t, k: string) => {
    if (k in t) return t[k];
    if (k === 'save') return () => { stack.push({ ...t }); };
    if (k === 'restore') return () => { Object.assign(t, stack.pop()); };
    if (k === 'measureText') return (s: string) => ({ width: s.length * 10 });
    return (...a: unknown[]) => { calls.push([k, t.globalAlpha, t.fillStyle, ...a]); };
  }, set: (t, k: string, v) => { t[k] = v; return true; } });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}
const old = { name: 'old' } as unknown as CanvasImageSource;
const blend = (kind: SceneTransition['kind'], progress: number) => { const { ctx, calls } = recorder(); blendScenes(ctx, kind, progress, old, 1280, 720); return calls.map(([name, alpha, , ...a]) => [name, alpha, ...a.map((x) => (x as { name?: string })?.name ?? x)]); };

test('each kind starts as the old scene and ends as the new one', () => {
  expect(blend('fade', 0)).toEqual([['drawImage', 1, 'old', 0, 0, 1280, 720]]); expect(blend('fade', 0.75)[0]![1]).toBe(0.25);
  expect(blend('black', 0.25)).toEqual([['drawImage', 1, 'old', 0, 0, 1280, 720], ['fillRect', 0.5, 0, 0, 1280, 720]]);
  expect(blend('black', 0.5)).toEqual([['fillRect', 1, 0, 0, 1280, 720]]); expect(blend('black', 1)).toEqual([['fillRect', 0, 0, 0, 1280, 720]]);
  expect(blend('push', 0.25)).toEqual([['drawImage', 1, 'new', 0, 0, 1280, 720, 960, 0, 1280, 720], ['drawImage', 1, 'old', -320, 0, 1280, 720]]);
  expect(blend('wipe', 0.25)).toContainEqual(['rect', 1, 320, 0, 960, 720]);
});

test('the labels are painted once, on top of both scenes', () => {
  const p = { ...project(fade), brandWatermark: 'Studio North' };
  const text = (calls: unknown[][]) => calls.filter((c) => c[0] === 'fillText').map((c) => c[3]);
  const during = recorder(); drawTransitionFrame(during.ctx, p, 1, 0.5, new Map(), old);
  expect(text(during.calls)).toEqual(['AI-generated', 'Studio North']);
  expect(during.calls.findIndex((c) => c[0] === 'drawImage')).toBeLessThan(during.calls.findIndex((c) => c[0] === 'fillText'));
  // Afterwards it is exactly the usual frame.
  const after = recorder(); drawTransitionFrame(after.ctx, p, 1, 2, new Map(), old); const usual = recorder(); drawFrame(usual.ctx, p, 1, 2, new Map());
  expect(after.calls).toEqual(usual.calls);
});
