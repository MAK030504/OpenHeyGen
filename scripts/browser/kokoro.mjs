import { join } from 'node:path';

// Offline equivalent of the desktop launcher's model mount. Every byte still
// goes through the production size and SHA-256 verifier and WASM worker.
export async function useKokoro(page) {
  const files = new Set(['cmudict.dict','model_quantized.onnx','af_heart.bin','af_bella.bin','am_adam.bin','am_michael.bin']);
  const loaded = [];
  for (const origin of ['https://huggingface.co/', 'https://cdn.jsdelivr.net/']) {
    await page.context().route(origin+'**', async route => {
      const filename = new URL(route.request().url()).pathname.split('/').pop();
      if (!files.has(filename)) return route.fallback();
      loaded.push(filename);
      return route.fulfill({ path:join(process.env.KOKORO_DIR,filename), headers:{'access-control-allow-origin':'*'} });
    });
  }
  return loaded;
}
