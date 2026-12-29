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

const blueOak = new Map([
  ['lru-cache', '11.6.6'], ['minimatch', '11.0.30'],
  ['@isaacs/nonrecursive-glob-match', '1.1.14'], ['graceful-fs', '4.2.12'],
]);
function unbundled(name, { license, version }) {
  if (license === 'BlueOak-1.0.0') return blueOak.has(name) && version === blueOak.get(name);
  if (/^lightningcss(?:-|$)/.test(name)) return license === 'MPL-2.0' && version === '1.33.0';
  if (/^@img\/sharp-libvips-/.test(name)) return license === 'LGPL-3.0-or-later';
  if (/^@img\/sharp-win32-/.test(name)) return license === 'Apache-2.0 AND LGPL-3.0-or-later';
  return name === '@img/sharp-wasm32' && license === 'Apache-2.0 AND LGPL-3.0-or-later AND MIT';
}

// A shared workspace lock includes CLI and server dependencies, optional test
// peers and two spreadsheet backends used only by their Node entry points.
function dependencies(packages, roots) {
  const seen = new Set(roots);
  for (const path of seen) {
    const pkg = packages[path];
    if (pkg?.link) seen.add(pkg.resolved);
    for (const name of Object.keys(pkg?.dependencies ?? {})) {
      if ((path === 'node_modules/read-excel-file' && name === 'unzipper-esm') ||
          (path === 'node_modules/write-excel-file' && name === 'archiver-node')) continue;
      let base = path;
      while (base && !packages[base + '/node_modules/' + name]) {
        base = base.slice(0, Math.max(0, base.lastIndexOf('/node_modules/')));
      }
      seen.add((base ? base + '/' : '') + 'node_modules/' + name);
    }
  }
  return seen;
}

export function auditPackages(packages, target, notices = '') {
  const web = target === 'browser';
  const lines = new Set(notices.split('\n'));
  const browser = web && packages['apps/web'] && dependencies(packages, ['apps/web']);
  const server = browser && dependencies(packages, ['', 'apps/runner']);
  for (const [path, entry] of Object.entries(packages)) {
    if (!path.includes('node_modules/') || entry.link) continue;
    const name = path.split('node_modules/').at(-1);
    const inBrowser = web && (browserWorkers.has(name) || (browser ? browser.has(path) : !entry.dev));
    const shipped = inBrowser || (server ? server.has(path) : !entry.dev);
    if (web && !shipped && unbundled(name, entry)) continue;
    const { license, version } = entry;
    const avatar = web && path === 'node_modules/@dicebear/avataaars' &&
      version === '9.4.3' && license === 'See LICENSE file';
    assert(avatar || allowed.has(license), 'Review ' + target + ' package licence for ' + path + ' (' + license + ')');
    if (!shipped) continue;
    assert(!native.test(path), 'Node-only image or inference runtime in production dependencies: ' + path);
    if (!inBrowser || excludedBrowser.has(name) || name.startsWith('@types/')) continue;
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
  return /(?:node_modules\/|(?:import\s*\(?|from)\s*["'])(?:lightningcss|archiver-node|unzipper-esm|mediabunny|guid-typescript|lru-cache|@napi-rs\/canvas)(?:\/|["'])|ort\.(?:webgl|all)\.(?:bundle\.)?(?:min\.)?m?js/.test(source);
}
