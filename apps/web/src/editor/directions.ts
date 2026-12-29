import type { Animation, LayerEffects } from '@openheygen/contracts';

/** A deliberately small, offline vocabulary. Return null rather than guessing at unknown words. */
export function motionDirection(words: string): LayerEffects | null {
  const input = words.toLowerCase();
  if (/\b(reset|still|none)\b/.test(input)) return { enter: 'none', exit: 'none', zoom: false };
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
  if (motion.enter === 'none' && motion.exit === 'none' && !motion.zoom) return null;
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
