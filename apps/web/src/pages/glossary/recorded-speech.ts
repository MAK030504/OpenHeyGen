import { decodeAudio, encodeWav, type DecodedAudio } from '@openheygen/studio-core';
import { termStore, type Entry } from './terms.ts';
import { spokenRule } from './pronunciation.ts';

/** Store short clips as mono PCM. The JSON backup includes them and can be used offline. */
export async function shortRecording(blob:Blob) {
  if (blob.size>5*1024*1024) throw Error('Use a short audio file under 5 MB.');
  const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer())
    .catch(()=>{throw Error('Could not read this recording. Choose a WAV file or record the word again.');});
  if (!audio.length || audio.duration>4.1) throw Error('Record up to four seconds for one word.');
  const samples = audio.getChannelData(0);
  if (!samples.some(n=>Math.abs(n)>.002)) throw Error('The clip sounds silent. Check your microphone and try again.');
  const file = encodeWav({samples, sampleRate:audio.sampleRate, durationSec:audio.duration});
  return new Promise<string>((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('Could not read this recording. Please try again.'));
    reader.readAsDataURL(file);
  });
}

/** Insert the actual clip in local narration. Only the chosen spelling is ever sent to other voice providers. */
export async function withRecordings(text:string, signal:AbortSignal, speak:(words:string)=>Promise<Blob>, draft?:Entry) {
  const parts = text.split(/(⟦rec[a-f\d]{32}⟧)/g);
  if (parts.length === 1) return speak(text);
  const entries = draft ? [draft] : termStore.get().flatMap(t=>t.say);
  const recordings = new Map(entries.filter(e=>e.recording).map(e=>[spokenRule(e,'browser-voice'),e.recording!] as const));
  const clips:DecodedAudio[] = [];
  for (const [index,part] of parts.entries()) {
    signal.throwIfAborted();
    if (index%2) {
      const data = recordings.get(part);
      if (!data) throw Error('This pronunciation was removed. Reopen the glossary and try again.');
      const bytes = Uint8Array.from(atob(data.split(',')[1]!), c=>c.charCodeAt(0));
      const clip = await decodeAudio(new Blob([bytes],{type:'audio/wav'}));
      if (!clip.durationSec || clip.durationSec>4.1) throw Error('Record up to four seconds for each pronunciation.');
      clips.push(clip);
    } else if (/[a-z0-9]/i.test(part.normalize('NFKD'))) clips.push(await decodeAudio(await speak(part.trim())));
  }
  signal.throwIfAborted();
  const sampleRate=clips[0]!.sampleRate, pause=Math.round(.05*sampleRate);
  const length=clips.reduce((n,clip)=>n+clip.samples.length+pause,-pause);
  const samples=new Float32Array(length);
  let offset=0;
  for (const clip of clips) { samples.set(clip.samples,offset); offset += clip.samples.length + pause; }
  return encodeWav({sampleRate,samples,durationSec:length/sampleRate});
}
