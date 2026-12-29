import { encodeWav, type DecodedAudio } from '@openheygen/studio-core';
import createStretch from 'signalsmith-stretch';
import worklet from 'signalsmith-stretch?url';

// Load the official AudioWorklet from this origin, including in static builds with a strict CSP.
createStretch.moduleUrl = worklet;

export async function stretchSpeech(audio: DecodedAudio, pitch: number, signal: AbortSignal, seconds = audio.durationSec): Promise<DecodedAudio> {
  signal.throwIfAborted();
  const rate = audio.durationSec / seconds;
  if (!Number.isFinite(rate) || rate < .5 || rate > 2)
    throw Error('Adjust the script or pace. The clip must be between half and twice the spoken length.');
  if (!Number.isFinite(pitch) || Math.abs(pitch) > 6) throw Error('Choose a pitch within six semitones.');
  if (rate === 1 && !pitch) return audio;
  const ctx = new OfflineAudioContext(1, Math.round(audio.sampleRate * seconds), audio.sampleRate);
  if (!ctx.audioWorklet) throw Error('Open this studio on localhost or HTTPS to adjust pitch or timing.');
  const node = await createStretch(ctx, {numberOfInputs:1, numberOfOutputs:1, outputChannelCount:[1]});
  try {
    signal.throwIfAborted();
    node.connect(ctx.destination);
    await node.addBuffers([audio.samples]);
    await node.schedule({ active:true, input:0, output:0, rate, semitones:pitch, formantCompensation:true });
    signal.throwIfAborted();
    const samples = (await ctx.startRendering()).getChannelData(0);
    signal.throwIfAborted();
    if (!samples.every(Number.isFinite) || !samples.some(value=>Math.abs(value)>0.0001))
      throw Error('No sound came back. Reset pitch and timing, then try again.');
    return {...audio, samples, durationSec:samples.length / audio.sampleRate};
  } finally {
    node.disconnect();
    node.port.close();
  }
}

export async function directSpeech(
  audio: DecodedAudio, levels: {volume:number; enhance:boolean; pitch:number}, target: number, signal: AbortSignal,
) {
  const adjusted = await stretchSpeech(audio, levels.pitch, signal, target || audio.durationSec);
  let gain = levels.volume;
  if (levels.enhance) {
    let peak = 0;
    for (const value of adjusted.samples) peak = Math.max(peak, Math.abs(value));
    if (peak) gain *= Math.min(4, .95 / peak);
  }
  return encodeWav({...adjusted, samples:adjusted.samples.map(value=>value*gain)});
}
