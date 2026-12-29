import type { ImageElement, Scene, VideoSettings } from '@openheygen/contracts';
import { sceneDuration } from './captions.ts';
import { layerTiming } from './layer-timing.ts';

export function videoDefaults(durationSec: number): VideoSettings | undefined {
  return Number.isFinite(durationSec) && durationSec > 0
    ? { durationSec, inSec: 0, outSec: durationSec, loop: false, fit: 'fit', volume: 0 }
    : undefined;
}

/** A non-looping excerpt holds its last frame, with silence for the remaining layer time. */
export function videoAt(video: VideoSettings | undefined, elapsed: number) {
  const t = Math.max(0, elapsed);
  if (!video) return { offset: t, frozen: false };
  const span = video.outSec - video.inSec;
  if (span <= 0) return { offset: video.inSec, frozen: true };
  const frozen = !video.loop && t >= span;
  const offset = frozen ? Math.max(video.inSec, video.outSec - 0.04) : video.inSec + (video.loop ? t % span : t);
  return { offset, frozen };
}

/** Schedule once per layer, including when a scene contains several generated speech segments. */
export function clipAudio(scene: Scene, layer: ImageElement, sceneStart: number, playFrom: number) {
  const video = layer.video;
  if (layer.hidden || !layer.clipAssetId || !video?.volume) return null;
  const timing = layerTiming(scene, layer);
  const duration = sceneDuration(scene);
  const start = sceneStart + timing.from * duration;
  const end = sceneStart + timing.to * duration;
  const at = Math.max(start, playFrom);
  if (at >= end) return null;
  const { offset, frozen } = videoAt(video, at - start);
  if (frozen) return null;
  return {
    delay: at - playFrom, offset, length: video.loop ? end - at : Math.min(end - at, video.outSec - offset),
    volume: video.volume, loop: video.loop, loopStart: video.inSec, loopEnd: video.outSec,
  };
}

type AudioPlan = NonNullable<ReturnType<typeof clipAudio>>;
/** Browser recordings may end the audio stream before the last picture. The gap must stay silent on each pass. */
export function* audibleParts(plan: AudioPlan, audioDuration: number) {
  if (!plan.loop || audioDuration >= plan.loopEnd) {
    if (plan.offset < audioDuration) yield plan;
    return;
  }
  if (audioDuration <= plan.loopStart || plan.loopStart >= plan.loopEnd) return;
  const end = plan.delay + plan.length;
  let offset = plan.offset;
  let delay = plan.delay;
  while (delay < end) {
    const length = Math.min(audioDuration - offset, end - delay);
    if (length > 0) yield {...plan,delay,offset,length,loop:false};
    const next = delay + plan.loopEnd - offset;
    if (next <= delay) break;
    delay = next;
    offset = plan.loopStart;
  }
}
