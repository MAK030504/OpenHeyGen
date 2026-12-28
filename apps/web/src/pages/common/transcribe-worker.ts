import { env, pipeline } from '@huggingface/transformers';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import type { SpeechPart, SpeechReply } from './transcribe.ts';

const send = (data: SpeechReply) => self.postMessage(data);
env.allowLocalModels = false;
env.useWasmCache = false;
const backend = env.backends.onnx.wasm!;
backend.numThreads = 1;
backend.wasmPaths = { wasm: new URL(wasm, self.location.href).href, mjs: new URL(mjs, self.location.href).href };
self.onmessage = async ({ data }: MessageEvent<Float32Array>) => {
  try {
    const infer = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny', {
      revision: 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7',
      device: 'wasm',
      dtype: 'q8',
      progress_callback: (event) => {
        if (event.status === 'progress') send({ progress: `Loading ${event.file} · ${Math.round(event.progress)}%` });
      },
    });
    send({ progress: 'Transcribing locally…' });
    const output = await infer(data, { return_timestamps: 'word', chunk_length_s: 25, stride_length_s: 4, task: 'transcribe' });
    const transcript = Array.isArray(output) ? output[0] : output;
    send({ parts: (transcript?.chunks ?? []) as SpeechPart[] });
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Unable to transcribe audio.' });
  }
};
