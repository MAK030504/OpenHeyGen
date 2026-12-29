import {
  buildTimeline, encodeWav, estimateScene, generateScene, type BoundProvider, type StudioStore,
} from '@openheygen/studio-core';
import { describeCost, photoSource, totalCost } from '../../editor/generate.ts';
import { fileName } from '../../pages/common/format.ts';
import { mixDub } from '../../pages/translate/dubbing.ts';
import { episodeScenes, type Episode } from './episode.ts';

/** Studio splits and caches each turn. Audio export never requests a portrait or animation. */
export async function exportAudio(
  store: StudioStore, episode: Episode, source: BoundProvider, signal: AbortSignal, report: (message: string) => void,
) {
  const { project } = episodeScenes(episode);
  const { manifest, voice } = source.adapter;
  for (const [i, scene] of project.scenes.entries()) {
    scene.avatarId = null;
    if (!voice || scene.voice?.providerId !== manifest.id || voice.lab?.isRevoked?.(scene.voice.voiceId))
      throw Error('Choose a voice from your current source for turn ' + (i + 1) + '.');
  }
  const still = photoSource(project.scenes[0]!, null)!;
  const estimates = project.scenes.map(scene => estimateScene(scene, source, still, episode.quality));
  const price = describeCost(totalCost(estimates), estimates.length);
  if ((manifest.location === 'remote' || estimates.some(e => e.usd !== 0)) &&
      !confirm('Send the dialogue to ' + manifest.name + ' for speech? Estimated cost is ' + price +
        '. ' + manifest.dataSent + ' Work already sent may be charged even if you cancel.')) return;
  for (const [index, scene] of project.scenes.entries()) {
    signal.throwIfAborted();
    const label = 'Turn ' + (index + 1) + ' of ' + project.scenes.length;
    report(label);
    scene.take = await generateScene({
      store, scene, voice: source, talkingPhoto: still, signal, resolution: episode.quality,
      onProgress: progress => report(label + ' · ' + (progress.note || progress.step)),
    });
  }
  const { duration, clips } = buildTimeline(project);
  if (duration > 600) throw Error('The recordings total more than ten minutes. Open Studio to export the full episode.');
  report('Mixing the recorded turns…');
  const parts: Blob[] = [];
  for (const clip of clips) {
    signal.throwIfAborted();
    const audio = clip.segment && await store.assets.get(clip.segment.audioAssetId);
    if (audio?.kind !== 'audio') throw Error('A voice recording was removed. Make the audio again.');
    parts.push(audio.blob);
  }
  const cues = clips.map(({start, duration}) => ({ start, end: start + duration, text: '' }));
  const track = await mixDub(duration, cues, parts, signal);
  signal.throwIfAborted();
  const samples = track.getChannelData(0);
  for (const [i, {start, end}] of cues.entries()) {
    const gain = project.scenes[clips[i]!.sceneIndex]!.voice?.volume ?? 1;
    if (gain === 1) continue;
    const until = Math.min(samples.length, Math.round(end * track.sampleRate));
    for (let offset = Math.round(start * track.sampleRate); offset < until; offset++) samples[offset]! *= gain;
  }
  report('Saving the episode to Media…');
  const blob = encodeWav({samples, sampleRate: track.sampleRate, durationSec: track.duration});
  return store.addAsset({kind: 'audio', name: fileName(project.title, 'wav'), blob, creative: {kind: 'voice'}});
}
