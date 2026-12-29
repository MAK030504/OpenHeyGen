import { env } from '@huggingface/transformers';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import { fetchVerified } from '../../lib/vendor/massless/model-runtime.js';

export interface LocalModel {
  label: string;
  id: string;
  revision: string;
  files: Record<string,[number,string]>;
}

// Feed pinned, verified assets to Transformers.js. Share the app's offline model cache.
export function configureWorker(model: LocalModel, progress: (text: string) => void) {
  env.allowLocalModels = false;
  env.useWasmCache = env.useBrowserCache = false;
  const backend = env.backends.onnx.wasm!;
  backend.numThreads = 1;
  backend.wasmPaths = { wasm: new URL(wasm, self.location.href).href, mjs: new URL(mjs, self.location.href).href };
  const base = 'https://huggingface.co/' + model.id + '/resolve/';
  const root = base + model.revision + '/';
  env.fetch = async input => {
    const url = String(input).replace(base+'main/', root);
    const name = url.startsWith(root) ? url.slice(root.length) : '';
    if (!Object.hasOwn(model.files,name)) return new Response(null,{status:404});
    const [size,sha256] = model.files[name]!;
    const buffer = await fetchVerified({url,size,sha256},model.label,(fraction,label) =>
      progress(label + (fraction ? ' · ' + Math.round(fraction*100)+'%' : '…')));
    return new Response(buffer, {headers:{
      'content-type':name.endsWith('.json')?'application/json':'application/octet-stream',
      'content-length':String(size)
    }});
  };
}
