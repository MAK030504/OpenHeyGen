import { encodeWav } from '@openheygen/studio-core';
import { inspect, type Media } from '../../modules/common/files.tsx';
import { movie } from '../../modules/common/convert.ts';
import { decodedSound, withFrames } from '../../modules/common/media-input.ts';
import { extractSpeech, speechSamples } from '../common/transcribe.ts';
import { clean, levels, MAX_SECONDS, RATE, sourceTimes, type Cut } from './speech.ts';

export async function readSource(blob: Blob, name: string, signal: AbortSignal) {
  if (!blob.size || blob.size > 250 * 1024 ** 2) throw Error('Choose an audio or video file under 250 MB.');
  let media: Media, audio: AudioBuffer | undefined;
  if (blob.type.startsWith('video/')) media = await inspect(blob,name);
  else {
    audio = await decodedSound(await blob.arrayBuffer(),RATE,signal);
    if (!audio) throw Error('Choose a readable WAV, MP3, M4A, WebM or MP4 file.');
    media={blob,name,video:false,width:0,height:0,seconds:audio.duration};
  }
  if (!(media.seconds > .1 && media.seconds <= MAX_SECONDS)) throw Error('Choose a recording from 0.1 seconds to 5 minutes.');
  signal.throwIfAborted();
  const samples = audio ? speechSamples(audio,media.seconds) : await extractSpeech(media,signal,RATE);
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
  const factor = Math.min(1,1920/Math.max(media.width,media.height));
  const even = (n:number) => Math.max(2,Math.round(n*factor/2)*2);
  const width=even(media.width), height=even(media.height);
  // The browser's media clock starts at the beginning of the file.
  const times = sourceTimes(result.timeline,0,0);
  const buffer = new AudioBuffer({numberOfChannels:1,length:result.audio.length,sampleRate:RATE});
  buffer.getChannelData(0).set(result.audio);
  return withFrames(media,signal,frame=>movie(width,height,result.seconds,async ctx=>{
    const next=times.next();
    if (next.done) throw Error('A frame could not be decoded. Try another video or download the WAV.');
    ctx.drawImage(await frame(next.value),0,0,width,height);
  },signal,progress,{mp4,audio:buffer}));
}
