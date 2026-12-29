import { ProviderError, type ProviderAdapter, type Voice } from '@openheygen/contracts';
import { voices } from './voice-files.ts';

type SpeechEngine = (args:{
  text:string; voice:string; speed:number; signal:AbortSignal; onStatus:(note:string)=>void;
})=>Promise<Blob>;
let engine:SpeechEngine|undefined;
/** The browser provides its worker entry point. Test and server imports never start a worker. */
export function setBrowserSpeechEngine(value:SpeechEngine|undefined) { engine=value; }

const id = 'browser-voice';
const library:Voice[] = (Object.keys(voices) as (keyof typeof voices)[]).map(voice=>({
  id:voice, name:({af_heart:'Heart',af_bella:'Bella',am_michael:'Michael',am_adam:'Adam'})[voice],
  gender:voice.startsWith('af_')?'female':'male', language:'en-US',
  description:'American English · Local speech',
}));
const about = 'Your text stays on this device. The first use may download 97 MB of model and pronunciation files.';
const maxChars = 2000;

export const browserVoice:ProviderAdapter = {
  manifest:{
    id, name:'Kokoro English', tagline:'Free English narration in your browser. '+about,
    dataSent:about, location:'browser', stages:['voice'], credentials:[], worksInBrowser:true,
    docsUrl:'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX',
  },
  check:async()=>engine && globalThis.crypto?.subtle && typeof Worker!=='undefined' && typeof WebAssembly!=='undefined'
    ? {ok:true,message:'This browser supports local speech. '+about}
    : {ok:false,message:'Try a current browser on a secure page or reopen the local app.'},
  voice:{
    defaultVoice:library[0], maxChars, speed:{min:0.5,max:2},
    listVoices:async()=>library.map(voice=>({...voice})),
    estimate:()=>({usd:0,note:'Free on this device.'}),
    async speak({text,voiceId,speed,language},{signal,onProgress}) {
      signal.throwIfAborted();
      if (!engine) throw new ProviderError(id,'unsupported','Reopen the app in a browser to create speech.');
      if (!Object.hasOwn(voices,voiceId)) throw new ProviderError(id,'invalid-input','Choose an English voice from the list.');
      if (language && !/^(en(?:[-_].*)?|english(?:\s.*)?)$/i.test(language.trim())) {
        throw new ProviderError(id,'unsupported','This source speaks English. Choose a voice source for the selected language.');
      }
      if (!/[a-z0-9]/i.test(text.normalize('NFKD')) || text.length>maxChars) {
        throw new ProviderError(id,'invalid-input','Enter English words or numbers in up to '+maxChars+' characters.');
      }
      if (!Number.isFinite(speed) || speed<0.5 || speed>2) throw new ProviderError(id,'invalid-input','Choose a speed between 0.5 and 2.');
      const audio = await engine({text,voice:voiceId,speed,signal,onStatus:note=>{
        onProgress?.({phase:note.startsWith('Downloading')?'downloading':'running',note});
      }});
      signal.throwIfAborted();
      if (audio.type!=='audio/wav' || audio.size<=44) throw new ProviderError(id,'unknown','The voice made no usable sound. Try a different line.');
      return {audio};
    },
  },
};
