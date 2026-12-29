import { AutoModelForAudioFrameClassification, PyAnnoteProcessor } from '@huggingface/transformers';
import { configureWorker, type LocalModel } from '../common/transcribe-model.ts';

// MIT pyannote segmentation 3.0. Run one short recording in one pass so its
// local speaker numbers are never reused across unrelated windows.
const model: LocalModel = {
  label: 'Speaker detection', id: 'onnx-community/pyannote-segmentation-3.0', revision:'733a93b6473d019a773298e08cefa686894b1854',
  files: {
    'config.json': [408,'5a4c6bb4f49f1b47c9bd398aac78b8cd4a9f30a0ff91b5c2dc68d05e13e160cf'],
    'preprocessor_config.json': [158,'dfc7d35a3895f8997eb94521e28b1921c03480a34fa9bcbb6bef1f1934f81480'],
    'onnx/model.onnx': [5986908,'057ee564753071c0b09b5b611648b50ac188d50846bff5f01e9f7bbf1591ea25'],
  },
};
configureWorker(model, progress => self.postMessage({progress}));
self.onmessage = async ({data:audio}: MessageEvent<Float32Array>) => {
  try {
    const processor = await PyAnnoteProcessor.from_pretrained(model.id, { revision:model.revision }) as PyAnnoteProcessor;
    const infer = await AutoModelForAudioFrameClassification.from_pretrained(model.id, {
      revision:model.revision, device:'wasm', dtype:'fp32',
    });
    self.postMessage({progress:'Locating speech and overlapping voices…'});
    const { logits } = await infer(await processor(audio));
    const [turns] = processor.post_process_speaker_diarization(logits, audio.length);
    self.postMessage({turns:turns ?? []});
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : 'Speaker detection failed. Name the speakers below.'});
  }
};
