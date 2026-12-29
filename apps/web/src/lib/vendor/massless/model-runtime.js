// Adapted from Chuck Crawley's massless (MIT) via OpenHiggsfield browser-studio.
// Use the app's own WASM runtime and avoid hosting a second copy of local files.
import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

import { fetchVerified } from './files.js';
export { fetchVerified };

let session;
export async function withModel(model, fn, progress) {
  if (!session) {
    const file = model.files.wasm;
    const bytes = await fetchVerified(file, model.name, progress);
    progress(1, 'Preparing the model…');
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = { wasm:new URL(wasm,self.location.href).href, mjs:new URL(mjs,self.location.href).href };
    session = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders:['wasm'], graphOptimizationLevel:'all' });
  }
  return fn({ort,session,backend:'wasm'});
}
