import type { Aspect, Asset, Consent, AvatarLayout, ImageElement } from '@openheygen/contracts';
import { saveIllustration } from '../avatars/illustration.ts';
import { bindConsent, checkPermission, poseAt, type SpeakerFrames, type StudioStore } from '@openheygen/studio-core';
import { movie } from '../../modules/common/convert.ts';
import type { Media } from '../../modules/common/files.tsx';
import { cleanPicture } from '../common/photo.ts';
import { draftProject, openNew } from '../common/projects.ts';

export type Recording = { file: File; buffer: AudioBuffer; peaks: number[] };
export type AudioSource = Pick<Asset, 'id' | 'createdAt' | 'consent'>;
export const movements = ['Still', 'Push in', 'Pull back', 'Pan right'];
export interface VideoOptions {
  aspect: Aspect;
  title: string;
  motion: string;
  seconds: number;
  recording?: Recording;
  audioSource?: AudioSource;
  picture?: Media;
  waveform: boolean;
  speaker?: { name: string; frames: SpeakerFrames; motion: NonNullable<AvatarLayout['speechMotion']> };
  consent: Consent | null;
}
export function waveform(samples: Float32Array, count = 80, otherChannels: Float32Array[] = []) {
  let loudest = 0;
  const channels = [samples, ...otherChannels];
  const bars = Array.from({ length: count }, (_, i) => {
    let peak = 0;
    const end = Math.floor(((i + 1) * samples.length) / count);
    for (const channel of channels)
      for (let j = Math.floor((i * samples.length) / count); j < end; j++)
        peak = Math.max(peak, Math.abs(channel[j]!));
    loudest = Math.max(loudest, peak);
    return peak;
  });
  return bars.map((v) => (loudest ? v / loudest : 0));
}
export async function recordingFrom(file: File) {
  if (file.size > 50 * 1024 ** 2) throw Error('Choose a recording up to 50 MB.');
  const buffer = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error('Cannot read this recording. Try WAV, MP3 or M4A.');
  });
  if (!buffer.duration || buffer.duration > 600) throw Error('Choose a recording up to ten minutes.');
  const rest = Array.from({ length: buffer.numberOfChannels - 1 }, (_, i) => buffer.getChannelData(i + 1));
  return { file, buffer, peaks: waveform(buffer.getChannelData(0), 80, rest) };
}
/** Keep permission tied to the original recording when reopening a draft or handing it to Studio. */
export async function checkAudioSource(store: StudioStore, source: AudioSource) {
  const asset = await store.assets.get(source.id);
  if (asset?.kind !== 'audio' || asset.createdAt !== source.createdAt || asset.consent?.attestedAt !== source.consent?.attestedAt)
    throw Error('The recording or its permission changed. Choose the recording again from Media.');
  if (asset.consent) await checkPermission(store, asset);
}
export async function checkPictureSource(store: StudioStore, id: string) {
  const asset = await store.assets.get(id);
  if (asset?.kind !== 'image') throw Error('This picture was removed from Media. Choose a different picture.');
  for (const avatar of await store.avatars.list()) {
    if (avatar.photoAssetId === id) await checkPermission(store, avatar);
  }
}
export async function checkClipSources(store: StudioStore, v: VideoOptions) {
  if (v.audioSource) await checkAudioSource(store, v.audioSource);
  if (v.picture?.assetId) await checkPictureSource(store, v.picture.assetId);
}
export function path(w: number, h: number, pw: number, ph: number, move: string, t: number) {
  const zoom = move === 'Push in' ? t : move === 'Pull back' ? 1 - t : move === 'Pan right' ? 1 : 0;
  const scale = Math.max(w / pw, h / ph) * (1 + zoom * 0.16);
  // Keep even a landscape photo in a tall frame within Studio's one-frame pan range.
  const shift = move === 'Pan right' ? (.5 - t) * Math.min(2 * w, pw * scale - w) : 0;
  return [(w - pw * scale) / 2 + shift, (h - ph * scale) / 2, pw * scale, ph * scale] as const;
}
export function dimensions(aspect: Aspect) {
  return { width: aspect === '16:9' ? 1280 : 720, height: aspect === '9:16' ? 1280 : 720 };
}
const titlePosition = (v: VideoOptions) => v.speaker ? .835 : v.recording && v.waveform ? .43 : .79;

/** The quick camera uses linear moves. Translate its endpoints into editable Studio keys. */
function cameraLayer(v: VideoOptions, picture: Media, assetId: string): ImageElement | undefined {
  const {width, height} = dimensions(v.aspect);
  const [, , w, h] = path(width, height, picture.width, picture.height, 'Still', 0);
  const keyframes = [0, 1].map(at => {
    const [left, , size] = path(width, height, picture.width, picture.height, v.motion, at);
    return {at, dx: (left + size / 2) / width - .5, dy: 0, scale: size / w, opacity: 1, curve: 'linear' as const};
  });
  // Very wide panoramas can exceed the Studio project's movement or layer bounds.
  if (w > 20 * width || h > 20 * height || keyframes.some(k => Math.abs(k.dx) > 1)) return;
  return {
    id: crypto.randomUUID(), type: 'image', name: picture.name.slice(0, 80), assetId,
    x: (1 - w / width) / 2, y: (1 - h / height) / 2, w: w / width, h: h / height,
    from: 0, to: 1, keyframes,
  };
}
export function drawFrame(ctx: CanvasRenderingContext2D, v: VideoOptions, t: number, picture?: ImageBitmap) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  if (picture) {
    // Transparent pixels must not reveal the previous frame as the picture moves.
    ctx.fillStyle = '#0c4358';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(picture, ...path(w, h, picture.width, picture.height, v.motion, t));
  }
  else {
    const fill = ctx.createLinearGradient(0, 0, w, h);
    fill.addColorStop(0, '#032731');
    fill.addColorStop(0.55, '#0c4358');
    fill.addColorStop(1, '#462789');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }
  if (v.speaker) {
    const buffer = v.recording?.buffer;
    const time = t * (buffer?.duration ?? 0);
    const pose = buffer ? poseAt(buffer, time, v.speaker.motion) : Math.round(Math.min(1, Math.max(0, t)) * 5);
    const avatar = v.speaker.frames[pose]!;
    const size = Math.min(w, h) * 0.66;
    const y = h * (v.title.trim() || v.waveform ? 0.4 : 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, y, size / 2 + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffffce';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w / 2, y, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, (w - size) / 2, y - size / 2, size, size);
    ctx.restore();
  }
  if (v.title.trim()) {
    const size = Math.min(w, h) * 0.069;
    ctx.font = 'bold ' + size + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#000b';
    ctx.fillText(v.title.trim(), w / 2, h * titlePosition(v), w * 0.88);
    ctx.shadowBlur = 0;
  }
  if (v.recording && v.waveform) {
    const speaker = v.speaker;
    const bars = v.recording.peaks;
    const step = (w * 0.77) / bars.length;
    bars.forEach((v, i) => {
      const height = Math.max(4, v * h * (speaker ? .1 : .22));
      ctx.fillStyle = i / bars.length <= t ? '#58e8f8' : '#ffffffba';
      ctx.fillRect(0.115 * w + i * step, h * (speaker ? .92 : .63) - height / 2, step * 0.67, height);
    });
  }
  ctx.restore();
}
function check(v: VideoOptions) {
  if (v.speaker && !v.recording) throw Error('Add a voice recording to animate the presenter.');
  if (v.recording && !v.consent?.attestedAt) throw Error('Confirm permission for the recording.');
  if (!v.recording && !v.picture) throw Error('Choose a picture or a recording.');
}
export async function renderQuick(v: VideoOptions, mp4: boolean, signal: AbortSignal, tick: (n: number) => void) {
  check(v);
  const { width, height } = dimensions(v.aspect);
  const photo = v.picture ? await createImageBitmap(v.picture.blob) : undefined;
  try {
    signal.throwIfAborted();
    return await movie(
      width,
      height,
      v.recording?.buffer.duration ?? v.seconds,
      (ctx, t) => drawFrame(ctx, v, t, photo),
      signal,
      tick,
      { audio: v.recording?.buffer, mp4 },
    );
  } finally {
    photo?.close();
  }
}
export async function editSources(store: StudioStore, v: VideoOptions, signal: AbortSignal) {
  check(v);
  await checkClipSources(store, v);
  const title = v.title.trim() || v.picture?.name || v.recording!.file.name;
  const project = draftProject({ title, aspect: v.aspect });
  const scene = project.scenes[0]!;
  if (!v.recording) scene.silentDurationSec = v.seconds;
  const created: string[] = [];
  try {
    if (v.picture?.assetId) {
      scene.background = { kind: 'image', assetId: v.picture.assetId };
    } else if (v.picture) {
      const blob = await cleanPicture(v.picture.blob);
      signal.throwIfAborted();
      const asset = await store.addAsset({ kind: 'image', blob, name: v.picture.name });
      created.push(asset.id);
      scene.background = { kind: 'image', assetId: asset.id };
    } else scene.background = { kind: 'color', color: '#0c4358' };
    if (v.picture && !v.speaker && v.motion !== 'Still' && scene.background.kind === 'image') {
      const layer = cameraLayer(v, v.picture, scene.background.assetId);
      if (!layer) throw Error('This picture moves too far for Studio. Choose Still or export the clip and open the export in Studio.');
      scene.background = { kind: 'color', color: '#0c4358' };
      scene.elements.push(layer);
    }
    if (v.title.trim()) {
      scene.elements.push({
        type: 'text', id: crypto.randomUUID(), name: 'Title', text: v.title.trim(),
        x: .06, y: titlePosition(v) - .08, w: .88, h: .16, from: 0, to: 1,
        weight: 800, size: v.aspect === '1:1' ? 66 : 50, align: 'center', color: '#ffffff', background: '#172031aa',
      });
    }
    if (v.speaker) {
      scene.avatarId = await saveIllustration(store, v.speaker.name, signal, true);
      scene.layout = { ...scene.layout, speechMotion: v.speaker.motion, mode: 'circle', scale: 1.2, y: v.title.trim() ? .4 : .5 };
    }
    if (v.audioSource?.consent) {
      scene.audioAssetId = v.audioSource.id;
    } else if (v.recording && v.consent) {
      signal.throwIfAborted();
      const asset = await store.addAsset({ kind: 'audio', blob: v.recording.file, name: v.recording.file.name });
      created.push(asset.id);
      await store.assets.put({ ...asset, consent: await bindConsent(v.consent, asset.blob) });
      scene.audioAssetId = asset.id;
    }
    await checkClipSources(store, v);
    signal.throwIfAborted();
    await openNew(store, project);
  } catch (e) {
    await Promise.allSettled(created.map((id) => store.assets.remove(id)));
    throw e;
  }
}
