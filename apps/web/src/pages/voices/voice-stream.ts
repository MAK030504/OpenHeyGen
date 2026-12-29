/**
 * Mono scheduling adapted from pkjy/pcm-player (MIT, public/licenses/voice-stream.txt)
 * https://github.com/pkjy/pcm-player/blob/7e54c13b07ec4b59179925703ef97f57076945c7/src/pcm-player.js
 * Use the provider's decoded blocks directly. Preserve samples for the finished WAV and
 * stop every scheduled block immediately if the caller closes the dialog or cancels.
 */
import type { RunContext, VoiceLab, VoiceStreamInput } from '@openheygen/contracts';
import { encodeWav } from '@openheygen/studio-core';

export async function playStream(stream: NonNullable<VoiceLab['stream']>, id: string, input: VoiceStreamInput, ctx: RunContext) {
  ctx.signal.throwIfAborted();
  if (typeof AudioContext === 'undefined') throw Error('Your browser cannot play a live stream. Open the studio in a browser with audio playback enabled.');
  const audioCtx = new AudioContext();
  let release!: () => void;
  const cancelled = new Promise<void>(resolve => { release = resolve; });
  const close = () => {
    release();
    if (audioCtx.state !== 'closed') void audioCtx.close().catch(() => {});
  };
  ctx.signal.addEventListener('abort', close, { once:true });
  let startTime = 0;
  let sampleRate = 0;
  let length = 0;
  let finished: Promise<void> | undefined;
  const blocks: Float32Array[] = [];
  try {
    await Promise.race([audioCtx.resume(), cancelled]);
    ctx.signal.throwIfAborted();
    await stream(id, input, (samples, rate) => {
      ctx.signal.throwIfAborted();
      if (!samples.length) return;
      if (!Number.isFinite(rate) || rate <= 0 || !samples.every(Number.isFinite))
        throw Error('The audio stream was damaged. No partial recording was saved.');
      if (sampleRate && sampleRate !== rate) throw Error('The audio format changed during playback.');
      sampleRate = rate;
      const bufferSource = audioCtx.createBufferSource();
      const audioBuffer = audioCtx.createBuffer(1, samples.length, rate);
      audioBuffer.getChannelData(0).set(samples);
      if (startTime < audioCtx.currentTime) startTime = audioCtx.currentTime;
      bufferSource.buffer = audioBuffer;
      bufferSource.connect(audioCtx.destination);
      finished = new Promise(resolve => { bufferSource.onended = () => {bufferSource.disconnect();resolve();}; });
      bufferSource.start(startTime);
      startTime += audioBuffer.duration;
      blocks.push(samples);
      length += samples.length;
    }, ctx);
    ctx.signal.throwIfAborted();
    if (!finished || !length) throw Error('No audio arrived. Check your voice source.');
    ctx.onProgress?.({phase:'running',note:'Playing your recording…'});
    await Promise.race([finished, cancelled]);
    ctx.signal.throwIfAborted();
    const samples = new Float32Array(length);
    let at = 0;
    for (const block of blocks) { samples.set(block, at); at += block.length; }
    return encodeWav({samples,sampleRate,durationSec:length/sampleRate});
  } finally {
    ctx.signal.removeEventListener('abort', close);
    close();
  }
}
