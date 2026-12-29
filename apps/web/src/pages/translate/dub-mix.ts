import type { DubCue, DubOptions } from './dubbing.ts';
import audioBufferToWav from './vendor/audio-wav.js';

export function timing(cue: DubCue, duration: number, seconds: number) {
  const room = Math.min(seconds, cue.end) - cue.start;
  if (!(room > 0) || !(duration > 0) || !Number.isFinite(duration)) throw Error('Check the duration of the cue and its recording.');
  const over = Math.max(0, duration - room);
  return { room, over, rate: Math.max(1,duration / room) };
}

export const tracks = [
  { kind:'ambience', level:'ambienceGain', title:'Ambience', initial:.5 },
  { kind:'music', level:'musicGain', title:'Music', initial:.25 },
] as const;

/** Keep relative levels and pan intact, including when two lines coincide. */
export function preventClipping(channels:Float32Array[]) {
  let peak = 0;
  for (const data of channels) for (let i=0; i<data.length; i++) peak = Math.max(peak,Math.abs(data[i]!));
  if (!Number.isFinite(peak)) throw Error('An audio track could not be read. Replace the recording and try again.');
  if (peak > 1) for (const data of channels) for(let i=0; i<data.length; i++) data[i]! *= .99 / peak;
}

export async function renderMix(seconds: number, cues: DubCue[], clips: Blob[], signal: AbortSignal,
  options: DubOptions, progress: (label:string)=>void) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds*48000), 48000);
  const warnings: string[] = [];
  const decode = async (blob:Blob, label:string) => {
    signal.throwIfAborted();
    const audio = await context.decodeAudioData(await blob.arrayBuffer()).catch(() => {
      throw Error('Cannot read ' + label + '. Try a WAV recording.');
    });
    signal.throwIfAborted();
    return audio;
  };
  const play = (buffer:AudioBuffer, start:number, end:number, gain:number) => {
    const volume = context.createGain();
    volume.gain.value = gain;
    volume.connect(context.destination);
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(volume);
    node.start(start);
    node.stop(end);
  };
  for (const {kind, level, title, initial} of tracks) {
    const file = options[kind];
    if (!file) continue;
    progress('Reading ' + title.toLowerCase() + '…');
    const bed = await decode(file, title.toLowerCase());
    play(bed, 0, seconds, options[level] ?? initial);
  }
  for (const [i, cue] of cues.entries()) {
    const name = 'Cue ' + (i + 1);
    progress('Fitting ' + name.toLowerCase() + ' of ' + cues.length);
    let audio = await decode(clips[i]!, name);
    const {room, over, rate} = timing(cue, audio.duration, seconds);
    if (rate > 2) throw Error(name + ' is ' + over.toFixed(2) + ' s too long. Shorten the line or extend its end time.');
    if (over > .001) {
      warnings.push(name + ' ran ' + over.toFixed(2) + ' s over and plays at ' + rate.toFixed(2) + '× to fit.');
      const { stretchSpeech } = await import('../../lib/voice/direction.ts');
      const samples = new Float32Array(audio.length);
      for (let channel=0;channel<audio.numberOfChannels;channel++) {
        const data = audio.getChannelData(channel);
        for (let j=0;j<samples.length;j++) samples[j]! += data[j]! / audio.numberOfChannels;
      }
      const fitted = await stretchSpeech({ samples, sampleRate:audio.sampleRate, durationSec:audio.duration }, 0, signal, room);
      audio = context.createBuffer(1, fitted.samples.length, fitted.sampleRate);
      audio.getChannelData(0).set(fitted.samples);
    }
    play(audio, cue.start, cue.end, cue.recording ? 1 : (cue.voice ?? options.voice)?.volume ?? 1);
  }
  signal.throwIfAborted();
  progress('Mixing dialogue and backgrounds…');
  const track = await context.startRendering();
  signal.throwIfAborted();
  preventClipping([track.getChannelData(0), track.getChannelData(1)]);
  return { track, warnings, wav:new Blob([audioBufferToWav(track)],{type:'audio/wav'}) };
}
