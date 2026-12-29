import type { LocalModel } from './transcribe-model.ts';

// Apache-2.0 Whisper Tiny, quantized ONNX conversion from onnx-community.
export const speechModel: LocalModel = {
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

// Helsinki-NLP/opus-mt-en-es (Apache-2.0), quantized ONNX conversion by Xenova.
export const spanishModel: LocalModel = {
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


export function modelFiles(model:LocalModel){
  return Object.entries(model.files).map(([name,[size]])=>({
    url:`https://huggingface.co/${model.id}/resolve/${model.revision}/${name}`,size
  }));
}
