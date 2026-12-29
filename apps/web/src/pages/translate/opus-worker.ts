import { pipeline } from '@huggingface/transformers';
import { configureWorker, type LocalModel } from '../common/transcribe-model.ts';
import { translatePhrases } from './phrases.ts';

// Helsinki-NLP/opus-mt-en-es (Apache-2.0), quantized ONNX conversion by Xenova.
const model: LocalModel = {
  label: 'English to Spanish',
  id: 'Xenova/opus-mt-en-es',
  revision: '4b002a4c7edd54a7ced58877258b87f7efd3f892',
  files: {
    'config.json': [1468,'499eae1f97eeba63172fc884f92fd727ae803b7ceb79c0f653aa4b011152af2f'],
    'tokenizer.json': [6262682,'285eb29e7155ee48851a77960797813f86a125f70d2c1a124f613f1fbd2b19c3'],
    'tokenizer_config.json': [282,'dfb00189b823fb0f15464e9c4e68dd8594f5e5ef5f8dc497468a37741e73aa1f'],
    'generation_config.json': [293,'b743baabb7da4c1a2f19fe558bd6b4c0c7c3b0762fcb5ca7a48fe5a2c2219803'],
    'onnx/encoder_model_quantized.onnx': [52899742,'03434edd1147e6c49e22066e9dc5888235e99cc35a6711d1c4ea5b06455d5da9'],
    'onnx/decoder_model_merged_quantized.onnx': [60212804,'58ee5ddd6e22d1693d8722b90c1486afb93700a4376cf28fd74175052ad530ae'],
  }
};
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
