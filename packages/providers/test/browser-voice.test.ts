import { afterEach, expect, it, vi } from 'vitest';
import { browserVoice as source, setBrowserSpeechEngine } from '../src/adapters/browser-voice.ts';
import { context, server } from './helpers.ts';
const request = {voiceId:'af_heart',text:'A small garden.',speed:1};
const stage = source.voice!;
afterEach(()=>setBrowserSpeechEngine(undefined));

it('lists four offline voices, including the free first choice, without sending text to a service',async()=>{
  const mock = server({});
  const {ctx} = context(mock.fetch,{});
  const voices = await stage.listVoices(ctx);
  expect(voices).toHaveLength(4);
  expect(stage.defaultVoice).toEqual(voices[0]);
  expect(voices[0]?.id).toBe(request.voiceId);
  const wav = new Blob([new Uint8Array(66)],{type:'audio/wav'});
  const engine = vi.fn(async (data:{onStatus:(note:string)=>void})=>{ data.onStatus('Downloading voice'); return wav; });
  setBrowserSpeechEngine(engine);
  const progress = vi.fn();
  expect((await stage.speak(request,{...ctx,onProgress:progress})).audio).toBe(wav);
  expect(engine).toHaveBeenCalledWith(expect.objectContaining({text:request.text,speed:request.speed,voice:request.voiceId}));
  expect(progress).toHaveBeenCalledWith({phase:'downloading',note:'Downloading voice'});
  expect(mock.calls).toEqual([]);
});

it('rejects missing engines, unsupported languages, unavailable speakers, excessive speed and cancellation before work',async()=>{
  const {ctx} = context(server({}).fetch,{});
  await expect(stage.speak(request,ctx)).rejects.toMatchObject({code:'unsupported'});
  const engine = vi.fn();
  setBrowserSpeechEngine(engine);
  for (const bad of [{language:'de'},{voiceId:'__proto__'},{speed:Infinity},{text:'?'},{text:'a'.repeat(2001)}]) {
    await expect(stage.speak({...request,...bad},ctx)).rejects.toThrow();
  }
  await expect(stage.speak(request,{...ctx,signal:AbortSignal.abort()})).rejects.toMatchObject({name:'AbortError'});
  expect(engine).not.toHaveBeenCalled();
});
