/** Clocked WebM export. Drawing a slow frame must never move the following cue. */
import { cancellable, throwIfCancelled } from './errors.ts';
import { FPS, muxWebm, PACKET_MS, SAMPLE_RATE, type OpusAudio, type WebmVideo } from './webm-writer.ts';

const AUDIO: AudioEncoderConfig = { codec: 'opus', sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: 128_000 };
type VideoMode = VideoEncoderConfig | 'webp';

export function* frameTimes(durationSec: number) {
  const end = Math.round(durationSec * 1e6);
  if (!Number.isSafeInteger(end) || end <= 0) throw new Error('The video needs a positive duration.');
  for (let i = 0; ; i++) {
    const timestamp = Math.round(i * 1e6 / FPS);
    if (timestamp >= end) return;
    yield { timestamp, duration: Math.min(end, Math.round((i + 1) * 1e6 / FPS)) - timestamp };
  }
}

// Lossy WebP contains a VP8 keyframe. Some browsers can encode it only through canvas.
// Extended RIFF files may put colour profiles and other padded chunks before it.
export function webpFrame(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length >= 12 && view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
    const end = Math.min(bytes.length, 8 + view.getUint32(4, true));
    for (let at = 12; at + 8 <= end;) {
      const length = view.getUint32(at + 4, true);
      if (at + 8 + length > end) break;
      if (view.getUint32(at) === 0x56503820 && length) return bytes.subarray(at + 8, at + 8 + length);
      at += 8 + length + length % 2;
    }
  }
  throw new Error('This browser cannot encode a VP8 video frame.');
}

async function keyframe(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
  if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot export WebP frames.');
  return webpFrame(new Uint8Array(await blob.arrayBuffer()));
}

export async function webmMode(width: number, height: number): Promise<VideoMode | null> {
  if (!(await AudioEncoder.isConfigSupported(AUDIO).catch(() => null))?.supported) return null;
  const config: VideoEncoderConfig = { codec: 'vp8', width, height, bitrate: 6_000_000, framerate: FPS, latencyMode: 'quality' };
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined'
    && (await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2;
  canvas.getContext('2d')?.fillRect(0, 0, 2, 2);
  return keyframe(canvas).then(() => 'webp' as const, () => null);
}

function copy(chunk: EncodedAudioChunk | EncodedVideoChunk) {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  return data;
}

async function encodeAudio(buffer: AudioBuffer, signal: AbortSignal): Promise<OpusAudio> {
  const packets: OpusAudio['packets'] = [];
  let head: OpusAudio['head'] | undefined;
  let failure: DOMException | undefined;
  const encoder = new AudioEncoder({
    error: (e) => { failure = e; },
    output: (chunk, meta) => {
      const desc = meta?.decoderConfig?.description;
      if (desc) head = ArrayBuffer.isView(desc) ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength).slice() : new Uint8Array(desc).slice();
      packets.push(copy(chunk));
    },
  });
  try {
    encoder.configure(AUDIO);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    const frames = SAMPLE_RATE * PACKET_MS / 1000;
    // A final packet of silence covers the Opus lookahead even if flush() doesn't pad it.
    for (let i = 0; i < buffer.length + frames; i += frames) {
      throwIfCancelled(signal);
      if (failure) throw failure;
      const data = new Float32Array(frames * 2);
      for (let j = 0; j < frames && i + j < buffer.length; j++) {
        data[2 * j] = left[i + j]!;
        data[2 * j + 1] = right[i + j]!;
      }
      const packet = new AudioData({ data, format: 'f32', timestamp: (i / frames) * PACKET_MS * 1000,
        numberOfFrames: frames, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
      try { encoder.encode(packet); } finally { packet.close(); }
      if (encoder.encodeQueueSize >= 50) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await cancellable(signal, encoder.flush());
    if (!head) throw new Error('The browser returned no Opus audio header.');
    return { head, packets };
  } finally { if (encoder.state !== 'closed') encoder.close(); }
}

interface ExportFrames {
  canvas: HTMLCanvasElement;
  mode: VideoMode;
  durationSec: number;
  signal: AbortSignal;
  mix: (context: OfflineAudioContext) => Promise<AudioBuffer>;
  draw: (sec: number) => Promise<boolean>;
  onProgress?: (fraction: number) => void;
}

export async function encodeWebm({ canvas, mode, durationSec, signal, mix, draw, onProgress }: ExportFrames): Promise<Blob> {
  const { width, height } = canvas;
  const context = new OfflineAudioContext(2, Math.ceil(durationSec * SAMPLE_RATE), SAMPLE_RATE);
  const audio = await encodeAudio(await cancellable(signal, mix(context)), signal);
  const video: WebmVideo[] = [];
  let failure: DOMException | undefined;
  const encoder = mode === 'webp' ? null : new VideoEncoder({
    error: (e) => { failure = e; },
    output: (chunk) => video.push({ ms: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key', data: copy(chunk) }),
  });
  try {
    if (mode !== 'webp') encoder!.configure(mode);
    let index = 0;
    for (const frame of frameTimes(durationSec)) {
      throwIfCancelled(signal);
      if (failure) throw failure;
      // Draw at the exact tick. Rounding down to microseconds can shift a boundary by a frame.
      const changed = await cancellable(signal, draw(index / FPS));
      if (encoder) {
        const image = new VideoFrame(canvas, frame);
        try { encoder.encode(image, { keyFrame: index % FPS === 0 }); } finally { image.close(); }
        if (encoder.encodeQueueSize >= 8) await cancellable(signal, encoder.flush());
      } else if (changed || index % FPS === 0) {
        const data = changed || !video.length ? await cancellable(signal, keyframe(canvas)) : video[video.length - 1]!.data;
        video.push({ ms: Math.round(frame.timestamp / 1000), key: true, data });
      }
      if (++index % 3 === 0) onProgress?.(frame.timestamp / (durationSec * 1e6));
    }
    if (encoder) await cancellable(signal, encoder.flush());
    if (encoder && video.length !== index) throw new Error('The browser skipped video frames. Close other tabs and try again.');
    throwIfCancelled(signal);
    return muxWebm({ width, height, durationSec, audio, video });
  } finally { if (encoder && encoder.state !== 'closed') encoder.close(); }
}
