import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import { createProject, createScene, openStore } from '@openheygen/studio-core';
import { clearVoice } from './withdraw.ts';
import { loadLiked, saveLiked } from './tags.ts';
import { playStream } from './voice-stream.ts';

afterEach(() => { vi.unstubAllGlobals(); });

test('withdrawal clears just the selected provider voice, preserving scripts and recorded audio', async () => {
  const storage = new Map<string,string>();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', {getItem:storage.get.bind(storage), setItem:storage.set.bind(storage)});
  const store = await openStore('voice-withdrawal');
  const voice = {providerId:'a', voiceId:'one', name:'Narrator', speed:1, volume:1};
  const take = {inputHash:'hash',segments:[],words:[],createdAt:1,durationSec:2,talkingPhotoProviderId:null};
  const draft = createProject();
  const generated = {...createScene(), script:'Keep this text', voice, take};
  const recorded = {...createScene(generated), audioAssetId:'mic'};
  const unrelated = {...createScene(generated),voice:{...voice, providerId:'b'}};
  draft.scenes = [generated,recorded,unrelated];
  await store.projects.put(draft);
  await store.avatars.put({id:'avatar',name:'Avatar',voice,photoAssetId:'face',createdAt:0,consent:{basis:'self',attestedAt:1}});
  saveLiked(['a:one','a:two','b:one']);
  await clearVoice(store,'a','one');
  const saved = await store.projects.get(draft.id);
  expect(saved?.updatedAt).toBeGreaterThan(draft.updatedAt);
  expect(saved?.scenes).toEqual([{...generated,voice:null,take:null},{...recorded,voice:null},unrelated]);
  expect((await store.avatars.get('avatar'))?.voice).toBeNull();
  expect(loadLiked()).toEqual(['a:two','b:one']);
  await clearVoice(store,'a','one');
  expect(await store.projects.get(draft.id)).toEqual(saved);
});

function audioDevice(autoplay = true) {
  const starts:number[]=[];
  const close = vi.fn(async()=>{});
  vi.stubGlobal('AudioContext',class {
    currentTime=1;
    close=close;
    resume=async()=>{};
    createBuffer(_:number,n:number,hz:number) {
      return {getChannelData:()=>new Float32Array(n),duration:n/hz};
    }
    createBufferSource() {
      return {onended:()=>{},connect:()=>{},disconnect:()=>{},start(time:number){
        starts.push(time);
        if (autoplay) queueMicrotask(this.onended);
      }};
    }
  });
  return {starts,close};
}

test('streaming playback schedules adjacent blocks and saves the complete mono recording',async()=>{
  const {starts,close} = audioDevice();
  const ctx={signal:new AbortController().signal,credentials:{}};
  const wav=await playStream(async(_id,_input,play)=>{
    play(new Float32Array([0.5,0]),16000);
    play(new Float32Array([-0.5]),16000);
  },'one',{text:'Hello'},ctx);
  expect(starts).toEqual([1,1+2/16000]);
  expect(wav.type).toBe('audio/wav');
  const bytes=new DataView(await wav.arrayBuffer());
  expect(bytes.getUint32(24,true)).toBe(16000);
  expect(bytes.getUint32(40,true)).toBe(6);
  expect(bytes.getInt16(44,true)).toBe(16383);
  expect(bytes.getInt16(48,true)).toBe(-16383);
  expect(close).toHaveBeenCalled();
});

test('disconnecting during playback closes the audio device and discards partial output', async()=>{
  const {close}=audioDevice(false);
  const controller=new AbortController();
  const ctx={signal:controller.signal,credentials:{},onProgress:()=>controller.abort()};
  await expect(playStream(async(_id,_input,play)=>{
    play(new Float32Array([0.5,0]),16000);
  },'one',{text:'Hello'},ctx)).rejects.toMatchObject({name:'AbortError'});
  expect(close).toHaveBeenCalled();
});
