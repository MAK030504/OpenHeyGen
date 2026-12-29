import { encodeWav } from '@openheygen/studio-core';
import { inspect, type Media } from '../../modules/common/files.tsx';
import { movie } from '../../modules/common/convert.ts';
import { extractSpeech } from '../common/transcribe.ts';
import { clean, levels, MAX_SECONDS, RATE, sourceTimes, type Cut } from './speech.ts';

export async function readSource(blob: Blob, name: string, signal: AbortSignal) {
  if (!blob.size || blob.size > 250 * 1024 ** 2) throw Error('Choose an audio or video file under 250 MB.');
  let media: Media;
  if (blob.type.startsWith('video/')) media = await inspect(blob, name);
  else {
    const {Input, BlobSource, ALL_FORMATS} = await import('mediabunny');
    const input = new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
    try {
      const seconds = (await input.computeDuration()) - (await input.getFirstTimestamp());
      media = {blob, name, video:false, width:0, height:0, seconds};
    } catch { throw Error('Choose a readable WAV, MP3, M4A, WebM or MP4 file.'); }
    finally { input.dispose(); }
  }
  if (!(media.seconds > .1 && media.seconds <= MAX_SECONDS)) throw Error('Choose a recording from 0.1 seconds to 5 minutes.');
  signal.throwIfAborted();
  const samples = await extractSpeech(media, signal, RATE);
  return {media, samples, energy: levels(samples)};
}

export async function processAudio(samples: Float32Array, cuts: Cut[], reduction: number, normalize: boolean, signal: AbortSignal) {
  const engine = reduction ? (await import('./speex.ts')).speexEngine() : async (source: Float32Array) => source;
  const result = await clean(samples, cuts, reduction, normalize, signal, engine);
  const seconds = result.audio.length / RATE;
  return {...result, seconds, blob:encodeWav({samples:result.audio, sampleRate:RATE, durationSec:seconds})};
}

export async function processVideo(media: Media, result: Awaited<ReturnType<typeof processAudio>>, mp4: boolean,
  signal: AbortSignal, progress: (fraction: number)=>void) {
  const { Input, ALL_FORMATS, BlobSource, CanvasSink } = await import('mediabunny');
  const input = new Input({source:new BlobSource(media.blob),formats:ALL_FORMATS});
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !await track.canDecode()) throw Error('This browser cannot decode the video. Download the cleaned audio instead.');
    const factor = Math.min(1, 1920 / Math.max(media.width, media.height));
    const even = (n: number) => Math.max(2, Math.round(n * factor / 2) * 2);
    const width = even(media.width), height = even(media.height);
    const times = sourceTimes(result.timeline, await input.getFirstTimestamp(), await track.getFirstTimestamp());
    const frames = new CanvasSink(track, {width,height,fit:'fill',poolSize:2}).canvasesAtTimestamps(times);
    const buffer = new AudioBuffer({numberOfChannels:1, length:result.audio.length, sampleRate:RATE});
    buffer.getChannelData(0).set(result.audio);
    try {
      return await movie(width,height,result.seconds,async ctx => {
        signal.throwIfAborted();
        const next = await frames.next();
        if (next.done || !next.value) throw Error('A frame could not be decoded. Try another video or download the WAV.');
        ctx.drawImage(next.value.canvas,0,0,width,height);
      },signal,progress,{mp4,audio:buffer});
    } finally { await frames.return(); }
  } finally { input.dispose(); }
}
