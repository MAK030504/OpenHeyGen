import type { Avatar, AvatarLayout } from '@openheygen/contracts';

/** Three mouth openings, then the same poses during a blink. */
export type SpeakerFrames = readonly [
  CanvasImageSource, CanvasImageSource, CanvasImageSource,
  CanvasImageSource, CanvasImageSource, CanvasImageSource,
];
type Source = (portrait: Avatar) => Promise<SpeakerFrames | undefined>;
let source: Source | undefined;
export function setSpeakerSource(load: Source) { source = load; }
export function loadSpeaker(avatar: Avatar) { return source?.(avatar); }

const HZ = 24;
const tracks = new WeakMap<AudioBuffer, Float32Array>();

/** The loudest channel drives each window, so stereo cancellation cannot hide a speaker.
 * The 90th percentile limits the effect of a single very loud click. */
function analyse(buffer: AudioBuffer) {
  const track = new Float32Array(Math.ceil(buffer.length * HZ / buffer.sampleRate));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c);
    for (let i = 0; i < track.length; i++) {
      const from = Math.floor(i * buffer.sampleRate / HZ);
      const to = Math.min(samples.length, Math.floor((i + 1) * buffer.sampleRate / HZ));
      let sum = 0, flips = 0;
      for (let j = from; j < to; j++) {
        const x = samples[j]!;
        sum += x * x;
        if (j > from && (x < 0) !== (samples[j - 1]! < 0)) flips++;
      }
      // Unvoiced, noisy consonants generally need a smaller opening.
      const rms = Math.sqrt(sum / (to - from || 1));
      const consonant = flips * HZ > 3500;
      const energy = rms < 0.004 ? 0 : rms * (consonant ? 0.38 : 1);
      track[i] = Math.max(track[i]!, energy);
    }
  }
  const voiced = track.filter((x) => x > 0).sort();
  const reference = Math.max(0.025, voiced[Math.floor(voiced.length * 0.9)] ?? 0);
  for (let i = 0; i < track.length; i++) track[i] = Math.min(1, track[i]! / reference);
  tracks.set(buffer, track);
  return track;
}

/** Stateless lookup lets the editor seek backwards and reproduce the same performance on export. */
export function poseAt(buffer: AudioBuffer | undefined, seconds: number, motion: AvatarLayout['speechMotion'], sceneTime = seconds): 0|1|2|3|4|5 {
  if (!buffer || !motion || seconds < 0 || seconds >= buffer.duration || !Number.isFinite(seconds)) return 0;
  const track = tracks.get(buffer) ?? analyse(buffer);
  const index = Math.floor(seconds * HZ);
  const level = (track[index - 1] ?? 0) * .24 + (track[index] ?? 0) * .61 + (track[index + 1] ?? 0) * .15;
  const blink = (sceneTime + 1.15) % 3.71 < 0.115 || (sceneTime + 1.26) % 8.9 < 0.1;
  if (level < .09) return blink ? 3 : 0;
  if (level < (motion === 'lively' ? .42 : .72)) return blink ? 4 : 1;
  return blink ? 5 : 2;
}
