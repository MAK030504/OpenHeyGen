/** How one scene takes over from the one before it. The first moments of the new scene play over the last picture of the old one, so no scene, word or caption moves in time. */
import type { Project, SceneTransition } from '@openheygen/contracts';
import { sceneDuration } from './captions.ts';

export const TRANSITION_MS = { min: 200, max: 2000, usual: 600 } as const;
export const DEFAULT_TRANSITION: SceneTransition = { kind: 'fade', ms: TRANSITION_MS.usual };

/** Somebody who jumps to this scene in an interactive page did not come from the scene before it. */
export function isJumpTarget(project: Project, sceneIndex: number): boolean {
  const id = project.scenes[sceneIndex]?.id;
  return project.scenes.some((s, i) => i !== sceneIndex - 1 && s.interactions?.some((a) => a.url === undefined && a.target === id));
}
/** The transition into a scene with its real length, or null when it starts with a cut. */
export function transitionInto(project: Project, sceneIndex: number): { kind: SceneTransition['kind']; seconds: number } | null {
  const scene = project.scenes[sceneIndex]; const chosen = scene?.transition;
  if (!scene || !chosen || sceneIndex < 1 || isJumpTarget(project, sceneIndex)) return null;
  // A short scene is always seen on its own for at least half of its time.
  const seconds = Math.min(chosen.ms / 1000, sceneDuration(scene) / 2);
  return seconds > 0 ? { kind: chosen.kind, seconds } : null;
}
/** Progress runs from 0 to 1 and starts and ends gently. */
export function transitionAt(project: Project, sceneIndex: number, time: number): { kind: SceneTransition['kind']; progress: number } | null {
  const into = transitionInto(project, sceneIndex);
  if (!into || time < 0 || time >= into.seconds) return null;
  const t = time / into.seconds;
  return { kind: into.kind, progress: t * t * (3 - 2 * t) };
}

/** The new scene is already on the canvas. Width and height are those of the frame, whatever the canvas measures. */
export function blendScenes(ctx: CanvasRenderingContext2D, kind: SceneTransition['kind'], progress: number, before: CanvasImageSource, width: number, height: number): void {
  ctx.save();
  if (kind === 'fade') { ctx.globalAlpha = 1 - progress; ctx.drawImage(before, 0, 0, width, height); }
  else if (kind === 'black') {
    if (progress < 0.5) ctx.drawImage(before, 0, 0, width, height);
    ctx.globalAlpha = 1 - Math.abs(progress * 2 - 1); ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, width, height);
  } else if (kind === 'push') {
    const shift = width * progress;
    ctx.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height, width - shift, 0, width, height);
    ctx.drawImage(before, -shift, 0, width, height);
  } else {
    ctx.beginPath(); ctx.rect(width * progress, 0, width * (1 - progress), height); ctx.clip();
    ctx.drawImage(before, 0, 0, width, height);
  }
  ctx.restore();
}
