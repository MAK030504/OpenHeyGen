/** Deterministic seeking for thumbnails, editor and video export. No playback clock of its own. */
import type { MotionKey, MotionCurve } from '@openheygen/contracts';
import { Easing, Interpolation } from '@tweenjs/tween.js';

const easing: Record<MotionCurve, (n: number) => number> = {
  linear: Easing.Linear.None,
  in: Easing.Quadratic.In,
  out: Easing.Quadratic.Out,
  smooth: Easing.Cubic.InOut,
  bounce: Easing.Bounce.Out,
  hold: n => n === 1 ? 1 : 0,
};
const mix = Interpolation.Utils.Linear;
export const restingMotion = (): MotionKey => ({
  at: 0, dx: 0, dy: 0, scale: 1, opacity: 1, curve: 'smooth',
});

/** Hold the outside points when the playhead is before the first or after the last. */
export function motionAt(keys: readonly MotionKey[] | undefined, at: number): MotionKey {
  if (!keys?.length) return { ...restingMotion(), at };
  const right = keys.findIndex(k => k.at > at);
  if (right === -1) return { ...keys[keys.length-1]!, at };
  if (!right) return { ...keys[0]!, at };
  const a = keys[right-1]!, b = keys[right]!;
  const t = easing[a.curve]((at - a.at) / (b.at - a.at));
  return {
    at,
    dx: mix(a.dx, b.dx, t),
    dy: mix(a.dy, b.dy, t),
    scale: mix(a.scale, b.scale, t),
    opacity: mix(a.opacity, b.opacity, t),
    curve: a.curve,
  };
}
