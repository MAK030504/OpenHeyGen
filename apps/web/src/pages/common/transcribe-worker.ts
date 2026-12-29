import { pipeline, Tensor } from '@huggingface/transformers';
import type { SpeechPart, SpeechReply } from './transcribe.ts';
import { configureWorker, type LocalModel } from './transcribe-model.ts';

// Apache-2.0 Whisper Tiny, quantized ONNX conversion from onnx-community.
const model: LocalModel = {
  label: 'Whisper Tiny', id: 'onnx-community/whisper-tiny', revision: 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7',
  files: {
    'config.json': [2243,'46aeea0a406afbeb563fc8e59ca10609203df4299af6a83f73752fef369efd2d'],
    'tokenizer.json': [2480466,'27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
    'tokenizer_config.json': [282683,'2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce'],
    'generation_config.json': [3772,'f5c67e5a4f7102f8cb4d058bc95da276bbc19eeec997267c3bb0f25ef68facd1'],
    'preprocessor_config.json': [339,'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
    'onnx/decoder_model_merged_quantized.onnx': [30719241,'25e807a962b6349356d0ea5d0dfe530b7e5bf0e2a484aeca0359d03143faddd3'],
    'onnx/encoder_model_quantized.onnx': [10124990,'2af4a414ca47aa30f61246017e5fe82b0a8d229281d1255ba666a2a7f6b84d19'],
  }
};
const send = (data: SpeechReply) => self.postMessage(data);
configureWorker(model, progress=>send({progress}));

self.onmessage = async ({ data: {audio, language} }: MessageEvent<{audio:Float32Array; language:string}>) => {
  try {
    const infer = await pipeline('automatic-speech-recognition', model.id, {
      revision: model.revision, device: 'wasm', dtype: 'q8',
    });
    let spoken = language.split(' (')[0]!.toLowerCase();
    if (!spoken) {
      // Transformers.js otherwise assumes English. Ask Whisper for the language
      // after the start token, using only the opening 30 seconds.
      send({progress:'Detecting language…'});
      const config = infer.model.generation_config as unknown as {decoder_start_token_id:number;lang_to_id:Record<string,number>};
      const { input_features } = await infer.processor(audio.subarray(0, 30*16000));
      const decoder_input_ids = new Tensor('int64',[BigInt(config.decoder_start_token_id)],[1,1]);
      const { logits } = await infer.model({input_features,decoder_input_ids});
      const best = Object.entries(config.lang_to_id).sort((a,b)=>logits.data[b[1]]-logits.data[a[1]])[0]!;
      spoken = best[0].slice(2,-2);
    }
    const label = language || new Intl.DisplayNames(['en'],{type:'language'}).of(spoken) || spoken;
    send({ progress: 'Transcribing locally · '+label });
    const output = await infer(audio, { return_timestamps: 'word', chunk_length_s: 25, stride_length_s: 4, task: 'transcribe', language: spoken });
    const transcript = Array.isArray(output) ? output[0] : output;
    send({ parts: (transcript?.chunks ?? []) as SpeechPart[], language:label });
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Unable to transcribe audio.' });
  }
};
