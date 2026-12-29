// Use both lockfiles, including platform variants absent on this machine.
import assert from 'node:assert/strict';

const allowed = new Set([
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'ISC',
  'Unlicense', 'CC0-1.0', 'OFL-1.1', 'Zlib', '(MIT OR CC0-1.0)',
]);
const native = /(?:^|\/)(?:sharp|@img\/sharp-[^/]+|onnxruntime-node)(?:\/|$)/;
const browserWorkers = new Set(['@huggingface/transformers', '@huggingface/jinja', '@huggingface/tokenizers', 'onnxruntime-common']);
const excludedBrowser = new Set([
  '@napi-rs/canvas', // optional PDF.js Node backend
  'guid-typescript', // only ONNX WebGL, absent from the WASM and WebGPU entries
  'typescript', 'csstype', 'undici-types',
]);

function developmentOnly(name, { license, version }) {
  if (name === 'lru-cache') return license === 'BlueOak-1.0.0' && version === '11.6.6';
  if (/^lightningcss(?:-|$)/.test(name)) return license === 'MPL-2.0' && version === '1.33.0';
  if (/^@img\/sharp-libvips-/.test(name)) return license === 'LGPL-3.0-or-later';
  if (/^@img\/sharp-win32-/.test(name)) return license === 'Apache-2.0 AND LGPL-3.0-or-later';
  return name === '@img/sharp-wasm32' && license === 'Apache-2.0 AND LGPL-3.0-or-later AND MIT';
}

export function auditPackages(packages, target, notices = '') {
  const web = target === 'browser';
  const lines = new Set(notices.split('\n'));
  for (const [path, entry] of Object.entries(packages)) {
    if (!path.includes('node_modules/') || entry.link) continue;
    const name = path.split('node_modules/').at(-1);
    const shipped = !entry.dev || (web && browserWorkers.has(name));
    if (web && !shipped && developmentOnly(name, entry)) continue;
    const { license, version } = entry;
    const avatar = web && path === 'node_modules/@dicebear/avataaars' &&
      version === '9.4.3' && license === 'See LICENSE file';
    assert(avatar || allowed.has(license), 'Review ' + target + ' package licence for ' + path + ' (' + license + ')');
    if (!shipped) continue;
    assert(!native.test(path), 'Node-only image or inference runtime in production dependencies: ' + path);
    if (!web || excludedBrowser.has(name) || name.startsWith('@types/')) continue;
    const credit = name + ' ' + version + ' (' + license + ')';
    assert(lines.has(credit), 'Missing browser licence for ' + credit);
    if (avatar) {
      assert(notices.includes('Free for personal and commercial use (https://avataaars.com/)'));
      assert(notices.includes('Florian Körner') && /# Code[\s\S]{0,120}MIT License/.test(notices));
    }
  }
}

// Distribution tests check emitted files as well as the npm metadata above.
export function excludedModule(source) {
  // PDF.js probes @napi-rs/canvas using a lazy Node-only require. Reject
  // actual imports and file paths without matching the unused probe.
  return /(?:node_modules\/|(?:import\s*\(?|from)\s*["'])(?:lightningcss|mediabunny|guid-typescript|lru-cache|@napi-rs\/canvas)(?:\/|["'])|ort\.(?:webgl|all)\.(?:bundle\.)?(?:min\.)?m?js/.test(source);
}
