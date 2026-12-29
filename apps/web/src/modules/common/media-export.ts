/**
 * Adapted from OpenFal's Apache-2.0 web/src/tools/media-export.js.
 * Added variable frame timestamps, exact trims, resampling, typed muxers and a fractional progress callback.
 */
import { addWebmDuration } from '@openheygen/studio-core';

const micros = (seconds: number) => Math.round(seconds * 1e6);
interface Options {
  canvas: HTMLCanvasElement; total: number; mp4?: boolean; audio?: AudioBuffer; fps?: number;
  times?: number[];
  draw: (time: number, index: number) => void | Promise<void>;
  signal: AbortSignal; progress: (fraction: number) => void;
}

function encodeSamples(encoder: AudioEncoder, audio: AudioBuffer, offset: number, size: number) {
  const {sampleRate, numberOfChannels} = audio;
  const data = new Float32Array(numberOfChannels * size);
  for (let channel = 0; channel < numberOfChannels; channel++)
    data.set(audio.getChannelData(channel).subarray(offset, offset + size), channel * size);
  const chunk = new AudioData({
    format:'f32-planar', sampleRate, numberOfChannels, numberOfFrames:size, data,
    timestamp:micros(offset / sampleRate),
  });
  try { encoder.encode(chunk); } finally { chunk.close(); }
}

async function soundtrack(input: AudioBuffer) {
  if (input.sampleRate === 48000 && input.numberOfChannels <= 2) return input;
  const ctx = new OfflineAudioContext(Math.min(2,input.numberOfChannels), Math.ceil(input.duration * 48000), 48000);
  const player = ctx.createBufferSource();
  player.buffer = input;
  player.connect(ctx.destination);
  player.start();
  return ctx.startRendering();
}

async function container(mp4: boolean, width: number, height: number, fps?: number, audio?: AudioBuffer) {
  const track = audio && { sampleRate:audio.sampleRate, numberOfChannels:audio.numberOfChannels };
  const shape = {width, height, frameRate:fps};
  if (mp4) {
    const {Muxer, ArrayBufferTarget} = await import('mp4-muxer');
    return new Muxer({
      target:new ArrayBufferTarget(), video:{codec:'avc', ...shape},
      audio:track && {codec:'aac', ...track}, fastStart:'in-memory', firstTimestampBehavior:'offset',
    });
  }
  const {Muxer, ArrayBufferTarget} = await import('webm-muxer');
  return new Muxer({
    target:new ArrayBufferTarget(), video:{codec:'V_VP9', ...shape},
    audio:track && {codec:'A_OPUS', ...track}, firstTimestampBehavior:'offset',
  });
}

export async function encodeFrames({canvas, total, mp4=false, fps=24, times, audio:input, draw, signal, progress}: Options) {
  signal.throwIfAborted();
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined')
    throw Error('Video export needs WebCodecs. Use a recent Chrome over HTTPS or the desktop studio.');
  const {width,height} = canvas;
  if (!(total > 0 && Number.isFinite(total)) || !(fps > 0 && fps <= 240) || (times && !times.length))
    throw Error('Choose a valid duration and frame rate.');
  const videoConfig: VideoEncoderConfig = {
    codec: mp4 ? width*height > 2073600 ? 'avc1.420034' : 'avc1.42002a' : 'vp09.00.10.08',
    width, height, framerate:fps, bitrate:Math.max(1000000, width * height * 4),
    ...(mp4 && {avc:{format:'avc'}}),
  };
  if (!(await VideoEncoder.isConfigSupported(videoConfig)).supported)
    throw Error('This browser cannot encode that video format. Choose another size or format.');
  const audio = input && await soundtrack(input);
  const audioConfig: AudioEncoderConfig | undefined = audio && {
    codec:mp4?'mp4a.40.2':'opus', sampleRate:audio.sampleRate, numberOfChannels:audio.numberOfChannels, bitrate:128000,
  };
  if (audioConfig && (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined' ||
    !(await AudioEncoder.isConfigSupported(audioConfig)).supported))
    throw Error('This browser cannot encode the soundtrack. Choose ' + (mp4?'WebM':'MP4') + ' or use a recent Chrome.');
  const muxer = await container(mp4, width, height, times ? undefined : fps, audio);
  let failure: unknown;
  const error = (reason:unknown) => { failure ??= reason; };
  const check = () => { signal.throwIfAborted(); if (failure) throw failure; };
  const capture = (fn:()=>void) => {
    try { if (!signal.aborted && !failure) fn(); }
    catch (e) { error(e); }
  };
  let video: VideoEncoder | undefined, sound: AudioEncoder | undefined;
  const close = () => {
    for (const encoder of [video,sound]) if (encoder && encoder.state !== 'closed') encoder.close();
  };
  signal.addEventListener('abort',close,{once:true});
  try {
    check();
    video = new VideoEncoder({error,output:(chunk,meta)=>capture(()=>muxer.addVideoChunk(chunk,meta))});
    video.configure(videoConfig);
    if (audioConfig) {
      sound = new AudioEncoder({error,output:(chunk,meta)=>capture(()=>muxer.addAudioChunk(chunk,meta))});
      sound.configure(audioConfig);
    }
    const count = times?.length ?? Math.ceil(total * fps - 1e-8);
    let offset = 0, lastKey = -Infinity;
    for (let f = 0; f < count; f++) {
      check();
      const time = times?.[f] ?? f/fps;
      const end = times ? times[f+1] ?? total : Math.min(total,(f+1)/fps);
      if (micros(end) <= micros(time)) continue;
      await draw(time,f);
      check();
      const frame = new VideoFrame(canvas, {timestamp:micros(time), duration:micros(end)-micros(time)});
      const keyFrame = time-lastKey >= 2;
      if (keyFrame) lastKey = time;
      try { video.encode(frame,{keyFrame}); } finally { frame.close(); }
      if (sound && audio) {
        const until = Math.min(audio.length,Math.round(end*audio.sampleRate));
        while (offset < until) {
          check();
          const size = Math.min(960, until-offset);
          encodeSamples(sound,audio,offset,size);
          offset += size;
          if (sound.encodeQueueSize > 24) await new Promise(resolve=>setTimeout(resolve,4));
        }
      }
      // Let the UI process cancel clicks. Keep the codec queue bounded even on a long export.
      if (f%6 === 0) {
        progress(time/total);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      while (video.encodeQueueSize > 5 || (sound?.encodeQueueSize ?? 0) > 24) {
        check();
        await new Promise(resolve=>setTimeout(resolve,4));
      }
    }
    await Promise.all([video.flush(),sound?.flush()]);
    check();
    muxer.finalize();
    progress(1);
    const file=new Blob([muxer.target.buffer],{type:mp4?'video/mp4':'video/webm'});
    if (mp4) return file;
    const complete=await addWebmDuration(file,total,true);
    check();
    return complete;
  } catch (e) { check(); throw e; }
  finally { signal.removeEventListener('abort',close); close(); }
}
