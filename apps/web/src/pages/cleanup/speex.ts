import wasm from '@sapphi-red/speex-preprocess-wasm/speex.wasm?url';
import { loadSpeexModule, SpeexPreprocessor } from '@sapphi-red/speex-preprocess-wasm';
import type { CleanupEngine } from './speech.ts';

/** One isolated DSP state per take. The optional binary allows offline test execution. */
export function speexEngine(binary?: ArrayBuffer): CleanupEngine {
  return async (samples, rate, reduction, signal) => {
    signal.throwIfAborted();
    const data = binary ?? await fetch(wasm, { signal }).then(response => {
      if (!response.ok) throw Error('Cannot load the local speech filter. Retry or turn off noise reduction.');
      return response.arrayBuffer();
    });
    const module = await loadSpeexModule({ wasmBinary: data });
    const size = Math.round(rate * .02);
    const processor = new SpeexPreprocessor(module, size, rate);
    const frame = new Float32Array(size), output = new Float32Array(samples.length);
    try {
      processor.denoise = true;
      processor.noiseSuppress = -Math.min(40, Math.max(1, reduction));
      // Speex buffers one frame. Flush one extra block and skip the initial 20 ms of latency.
      for (let offset = 0; offset < samples.length + size; offset += size) {
        if (offset && offset % (size * 100) === 0) await new Promise(r => setTimeout(r, 0));
        signal.throwIfAborted();
        for (let j = 0; j < size; j++) frame[j] = Math.max(-1, Math.min(1, samples[offset + j] ?? 0));
        processor.process(frame);
        if (offset) output.set(frame.subarray(0, Math.min(size, samples.length - offset + size)), offset - size);
      }
      return output;
    } finally { processor.destroy(); }
  };
}
