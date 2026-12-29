import { expect, test } from 'vitest';
import { dubPlan } from '../translate/dubbing.ts';
import { preventClipping, timing } from '../translate/dub-mix.ts';
import { paintTranslation, readTimed, subtitles } from '../translate/timed.ts';
import toWav from '../translate/vendor/audio-wav.js';

const host = {start:0, end:1.25, text:'Open the door.'};
const guest = {start:.75, end:2, text:'Welcome!'};

test('overlapping speakers get independent requests and accurate overrun warnings', () => {
  const voice = {providerId:'speech', voiceId:'speaker-a',speed:.9,volume:1,name:'A'};
  const next = {...voice,voiceId:'speaker-b',speed:1.2,name:'B'};
  const plan = dubPlan([{...host,locked:true},{...guest,voice:next}],voice,'speech',s=>s.toUpperCase());
  expect(plan).toEqual([
    {request:{voiceId:'speaker-a',speed:.9,text:host.text}},
    {request:{voiceId:'speaker-b',speed:1.2,text:guest.text.toUpperCase()}},
  ]);
  expect(timing(host,1,2)).toEqual({room:1.25, over:0,rate:1});
  expect(timing(guest,1.5,2)).toEqual({room:1.25,over:.25,rate:1.2});
  expect(timing(guest,2,1.75)).toEqual({room:1,over:1,rate:2});
  expect(()=>timing(guest,2,.6)).toThrow(/duration/);
});

test('both subtitle formats retain simultaneous original timestamps', () => {
  for (const vtt of [false,true]) {
    const result = subtitles([guest,host], vtt);
    expect(result.match(/WEBVTT/g)?.length ?? 0).toBe(vtt ? 1 : 0);
    expect(result).toContain('\n2\n');
    expect(readTimed(result,vtt?'clip.vtt':'clip.srt',3)).toEqual([host,guest]);
  }
});

test('visual text always paints first, including when captions are turned off', () => {
  const lines:string[] = [];
  const ctx = {
    canvas:{width:720,height:480},save(){},restore(){},measureText:()=>({width:50}),
    strokeText(){},fillText(line:string){lines.push(line);},
  } as unknown as CanvasRenderingContext2D;
  const tick = () => {lines.push('Sign');};
  paintTranslation([host,guest],true,tick)(ctx,1);
  paintTranslation([host,guest],true,tick)(ctx,1.25);
  paintTranslation([host,guest],false,tick)(ctx,1);
  expect(lines).toEqual(['Sign','Open the door. • Welcome!', 'Sign', 'Welcome!', 'Sign']);
});

test('stereo PCM export preserves balance and interleaves normalized channel samples', () => {
  const channels = [Float32Array.of(2,-1),Float32Array.of(1,0)];
  preventClipping(channels);
  const wav = toWav({sampleRate:48000,numberOfChannels:2,getChannelData:(i:number)=>channels[i]!} as AudioBuffer);
  const bytes = new DataView(wav);
  expect(new TextDecoder().decode(wav.slice(0,4))).toBe('RIFF');
  expect(bytes.getUint16(22,true)).toBe(2);
  expect(bytes.getUint32(24,true)).toBe(48000);
  expect(bytes.getUint32(40,true)).toBe(8);
  expect([44,46,48,50].map(i=>bytes.getInt16(i,true))).toEqual([32439,16219,-16220,0]);
  expect(()=>preventClipping([Float32Array.of(NaN)])).toThrow(/audio track/);
});
