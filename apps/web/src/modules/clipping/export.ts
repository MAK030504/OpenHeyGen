import { RATE, sourceTimes, splice } from '../../pages/cleanup/speech.ts';
import { movie } from '../common/convert.ts';
import type { Media } from '../common/files.tsx';
import { cutSound, inputTracks, withFrames } from '../common/media-input.ts';
import { paintCaptions } from './segments.ts';
import { focusAt, phrases, shotTimeline, type Shot } from './takes.ts';

export async function exportShot(media: Media, shot: Shot, signal: AbortSignal, tick: (n:number)=>void) {
  const {width,height,start,end,words,removed,style} = shot;
  const timeline = shotTimeline(shot, media.seconds);
  const captions = phrases(words.filter((c,i) => c.end>start && c.start<end && !removed.has(i)),new Set());
  if (style && !captions.length) throw Error('Add captions inside the chosen range or select None.');
  const paint = paintCaptions(captions,style,0);
  const {audio:input,audioStart}=await inputTracks(media,signal);
  const track = input && cutSound(input,audioStart,start,end);
  const audio = track && new AudioBuffer({numberOfChannels:track.numberOfChannels,length:timeline.length,sampleRate:RATE});
  if (track && audio) for (let c=0;c<track.numberOfChannels;c++)
    audio.getChannelData(c).set(splice(track.getChannelData(c), timeline, false));
  const frames = sourceTimes(timeline,start,0);
  const scale = Math.max(width/media.width,height/media.height);
  const w = media.width*scale, h = media.height*scale;
  return withFrames(media,signal,frame=>movie(width,height,timeline.length/RATE,async ctx=>{
    const next=frames.next();
    if (next.done) throw Error('This frame could not be read.');
    const at = next.value;
    const position = focusAt(shot,at) / 100;
    ctx.drawImage(await frame(at+.00001),(width-w)*position,(height-h)*position,w,h);
    paint(ctx,at);
  },signal,tick,{audio,mp4:shot.mp4}));
}
