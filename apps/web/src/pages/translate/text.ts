import type { RunContext } from '@openheygen/contracts';
import type { BoundProvider } from '@openheygen/studio-core';
import { protectTranslation } from '../glossary/apply.ts';
import { termStore } from '../glossary/terms.ts';
import type { DubCue } from './dubbing.ts';

type Context = Required<Pick<RunContext,'signal'|'onProgress'>>;
type Reply = {progress:string}|{error:string}|{texts:string[]};

export const canTranslateHere = (from:string, targets:string[]) =>
  from === 'English' && targets.length === 1 && targets[0] === 'Spanish';

export const localMessage = 'Translate English to Spanish on this device? The first use downloads 120 MB from Hugging Face. Your text and files stay here.';

function translateHere(texts:string[],{signal,onProgress}:Context) {
  signal.throwIfAborted();
  return new Promise<string[]>((resolve,reject)=>{
    const worker = new Worker(new URL('./opus-worker.ts',import.meta.url),{type:'module'});
    const cancel = () => { worker.terminate(); reject(signal.reason); };
    const close = () => { worker.terminate(); signal.removeEventListener('abort',cancel); };
    signal.addEventListener('abort',cancel,{once:true});
    worker.onerror=()=>{ close(); reject(Error('The translator could not start. Reload this page and try again.')); };
    worker.onmessage=({data}:MessageEvent<Reply>)=>{
      if ('progress' in data) return onProgress({phase:'running',note:data.progress});
      close();
      if ('error' in data) reject(Error(data.error));
      else resolve(data.texts);
    };
    worker.postMessage(texts);
  });
}

/** A null source means an explicit local run. No paid fallback or implicit upload. */
export async function translateText(texts:string[],from:string,to:string,source:BoundProvider|null,ctx:Context) {
  if (!texts.length) return [];
  if (texts.some(text=>!text.trim())) throw Error('Complete the blank lines before translating.');
  if (!source && !canTranslateHere(from,[to])) throw Error('Choose English to Spanish or connect another source.');
  const terms = termStore.get();
  const values:string[] = [];
  const size = source ? 24 : texts.length;
  for (let i=0; i<texts.length; i+=size) {
    ctx.signal.throwIfAborted();
    const rules = protectTranslation(terms,to,texts.slice(i,i+size));
    ctx.onProgress({phase:'running',note:`Translating to ${to} · line ${i+1} of ${texts.length}`});
    const translated = source
      ? (await source.adapter.translate!.translate({texts:rules.inputs, sourceLanguage:from||undefined,targetLanguage:to},
        {...ctx,credentials:source.credentials})).texts
      : await translateHere(rules.inputs,ctx);
    ctx.signal.throwIfAborted();
    if (!Array.isArray(translated) || translated.length!==rules.inputs.length || translated.some(t=>typeof t!=='string' || !t.trim()))
      throw Error('The translation is incomplete. Try a shorter script.');
    values.push(...translated.map((t,i)=>rules.restore(t,i)));
  }
  return values;
}

export function copyForLanguage({start,end,text,speaker,face,overlap}:DubCue):DubCue {
  return {start,end,text,speaker,face,overlap};
}

/** Never overwrite a locked take. A structurally different target cannot be
 * regenerated against the original until the user explicitly unlocks it. */
export function planReview(cues:DubCue[], existing?:DubCue[]) {
  if(existing?.some(r=>r.locked) && existing.length!==cues.length)
    throw Error('This translation has locked cues and a different number of lines. Unlock those cues before replacing it.');
  const lines = cues.flatMap((row,i)=>existing?.[i]?.locked?[]:[row.text]);
  function apply(values:string[]) {
    if(values.length!==lines.length) throw Error('Missing translated lines. Try again.');
    let count=0;
    return cues.map((row,i)=>{
      const previous=existing?.[i];
      if(previous?.locked) return previous;
      return {...copyForLanguage(row),text:values[count++]!,voice:previous?.voice};
    });
  }
  return {lines,apply};
}
