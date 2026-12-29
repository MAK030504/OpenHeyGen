import { restingMotion } from '@openheygen/studio-core';
import type { Animation, LayerEffects, MotionCurve } from '@openheygen/contracts';

/** A deliberately small, offline vocabulary. Return null rather than guessing at unknown words. */
export function motionDirection(words: string): LayerEffects | null {
  const input = words.toLowerCase();
  if (/\b(reset|still|none)\b/.test(input)) return { enter: 'none', exit: 'none', zoom: false, keyframes: [] };
  const motion: LayerEffects = { enter: 'none', exit: 'none', zoom: /\bzoom/.test(input) };
  const animations: Record<string, Animation> = {
    fade: 'fade',
    slide: 'slide',
    rise: 'rise',
    grow: 'grow',
    pop: 'grow',
    float: 'rise',
  };
  for (const match of input.matchAll(/\b(fade|slide|rise|grow|pop|float)(?:\s+(in|out|away))?\b/g)) {
    motion[match[2] === 'out' || match[2] === 'away' ? 'exit' : 'enter'] = animations[match[1]!]!;
  }
  // Path directions describe the entire visible interval. Entrances stack with that path.
  const direction = input.match(/\b(?:move|drift|travel)\s+(left|right|up|down)\b(?:\s+(\d{1,3})%)?/);
  if (direction) {
    const name = direction[1];
    const amount = Math.min(100, Number(direction[2] ?? 25)) / 100;
    const dx = name === 'left' ? -amount : name === 'right' ? amount : 0;
    const dy = name === 'up' ? -amount : name === 'down' ? amount : 0;
    const curve: MotionCurve = /\blinear\b/.test(input) ? 'linear' : /\bbounce\b/.test(input) ? 'bounce' : 'smooth';
    const back = /\b(back|return)\b/.test(input);
    motion.keyframes = [
      { ...restingMotion(), curve },
      { ...restingMotion(), curve, at: back ? .5 : 1, dx, dy },
      ...(back ? [{ ...restingMotion(), at: 1 }] : []),
    ];
  }
  if (motion.enter === 'none' && motion.exit === 'none' && !motion.zoom && !motion.keyframes) return null;
  const duration = input.match(/(\d*\.?\d+)\s*(ms|s)/);
  motion.transitionMs = duration
    ? Math.max(100, Math.min(2000, Math.round(Number(duration[1]) * (duration[2] === 's' ? 1000 : 1))))
    : /slow/.test(input)
      ? 1000
      : /fast|quick/.test(input)
        ? 200
        : 500;
  return motion;
}
export function voiceDirection(words: string, range = { min: 0.5, max: 2 }) {
  const calm = /calm|slow|gentle|relax|soft|quiet/i.test(words);
  const bright = /energetic|excited|brisk|quick|fast|upbeat|loud/i.test(words);
  const neutral = /normal|neutral|natural/i.test(words);
  if (!calm && !bright && !neutral) return null;
  const speed = neutral ? 1 : /fast|quick|brisk/i.test(words) ? 1.2 : calm ? 0.85 : 1.15;
  return {
    speed: Math.max(range.min, Math.min(range.max, speed)),
    volume: /soft|quiet|gentle/i.test(words) ? 0.65 : /loud/i.test(words) ? 1 : calm ? 0.8 : 1,
  };
}
