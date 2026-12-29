import type { Media } from './files.tsx';
import { mediaTimes } from './media-times.ts';

/** Use the browser's codec support for MP4, QuickTime, WebM and audio-only inputs. */
export async function decodedSound(bytes: ArrayBuffer, rate: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const audio = await new OfflineAudioContext(2,1,rate).decodeAudioData(bytes).catch(() => undefined);
  signal.throwIfAborted();
  return audio;
}

export async function inputTracks(media: Media, signal: AbortSignal, readAudio = true, rate = 48000) {
  signal.throwIfAborted();
  const bytes = await media.blob.arrayBuffer();
  signal.throwIfAborted();
  const times = media.video ? await mediaTimes(bytes) : {frames:[],hasAudio:true,audioStart:0};
  const audio = readAudio && times.hasAudio !== false ? await decodedSound(bytes,rate,signal) : undefined;
  if (readAudio && times.hasAudio && !audio)
    throw Error('This browser could not decode the soundtrack. Try another file or a recent Chrome.');
  signal.throwIfAborted();
  return { ...times, audio };
}

/** A video and audio track can begin at different times. Preserve a leading gap when trimming. */
export function cutSound(buffer: AudioBuffer, origin: number, start: number, end: number): AudioBuffer {
  const {sampleRate, numberOfChannels} = buffer;
  const length = Math.max(1,Math.round((end-start)*sampleRate));
  const shift = Math.round((origin-start)*sampleRate);
  if (shift===0 && length===buffer.length) return buffer;
  const audio = new AudioBuffer({sampleRate,numberOfChannels,length});
  if (shift >= length || -shift >= buffer.length) return audio;
  for (let c=0;c<numberOfChannels;c++) {
    const input = buffer.getChannelData(c);
    audio.getChannelData(c).set(input.subarray(Math.max(0,-shift),length-shift),Math.max(0,shift));
  }
  return audio;
}

function ready(el: HTMLVideoElement, event: 'loadeddata' | 'seeked', signal: AbortSignal, begin: () => void) {
  signal.throwIfAborted();
  return new Promise<void>((resolve,reject)=>{
    const done = () => {
      clearTimeout(timer);
      el.removeEventListener(event,loaded);
      el.removeEventListener('error',fail);
      signal.removeEventListener('abort',abort);
    };
    const loaded = () => {done();resolve();};
    const fail = () => {done();reject(Error('A video frame could not be read. Try a different video or download the audio.'));};
    const abort = () => {done();reject(signal.reason);};
    const timer = setTimeout(fail,15000);
    el.addEventListener(event,loaded);
    el.addEventListener('error',fail);
    signal.addEventListener('abort',abort,{once:true});
    try { begin(); } catch (e) { done(); reject(e); }
  });
}

/** Seeking a paused source avoids dropping frames when encoding is slower than playback. */
export async function withFrames<T>(media: Media, signal: AbortSignal,
  run: (frame:(time:number)=>Promise<HTMLVideoElement>)=>Promise<T>): Promise<T> {
  const video=document.createElement('video'), url=URL.createObjectURL(media.blob);
  video.muted=true;
  video.playsInline=true;
  video.preload='auto';
  try {
    await ready(video,'loadeddata',signal,()=>{video.src=url;});
    return await run(async time=>{
      signal.throwIfAborted();
      const to = Math.max(0,Math.min(time,media.seconds-.00001));
      if (Math.abs(video.currentTime-to)>.000001)
        await ready(video,'seeked',signal,()=>{video.currentTime=to;});
      signal.throwIfAborted();
      return video;
    });
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
