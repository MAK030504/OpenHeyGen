import { pipeline } from '@huggingface/transformers';
import { configureWorker } from '../common/transcribe-model.ts';
import { translatePhrases } from './phrases.ts';

import { spanishModel as model } from '../common/language-models.ts';

const progress = (progress:string)=>self.postMessage({progress});
configureWorker(model,progress);

self.onmessage = async ({data}:MessageEvent<string[]>)=>{
  try {
    const translate = await pipeline('translation',model.id,{revision:model.revision,device:'wasm',dtype:'q8'});
    const texts:string[] = [];
    for(const line of data){
      progress(`Translating line ${texts.length+1} of ${data.length}…`);
      texts.push(await translatePhrases(line,async phrase=>{
        if (phrase.length>480) throw Error('Split long lines into shorter cues, then translate again.');
        const [result] = await translate(phrase,{num_beams:1,max_new_tokens:512});
        return result?.translation_text.trim() ?? '';
      }));
    }
    self.postMessage({texts});
  } catch (error) {
    const text = error instanceof Error ? error.message : '';
    self.postMessage({error:/^(Split long|Could not|No translation)/.test(text)
      ? text : 'Could not translate on this device. Try shorter lines, a recent Chrome or another translation source.'});
  }
};
