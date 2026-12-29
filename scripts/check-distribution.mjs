import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const lock = json('package-lock.json').packages;
const manifest = json('apps/web/package.json');
const transformers = '@huggingface/transformers';
const version = manifest.devDependencies[transformers];
assert.equal(version, lock['node_modules/' + transformers].version, 'Pin the browser Transformers dependency to the lockfile version.');

const allowed = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Unlicense', 'CC0-1.0', 'OFL-1.1', 'Zlib']);
// PptxGenJS includes JSZip under its MIT option. Both pako notices ship in slides/NOTICES.txt.
const slideLicences = new Map([
  ['node_modules/jszip@3.10.2 (MIT OR GPL-3.0-or-later)', ['MIT']],
  ['node_modules/pako@1.0.11 (MIT AND Zlib)', ['MIT', 'Zlib']],
]);
const native = /(?:^|\/)(?:sharp|@img\/sharp-[^/]+|onnxruntime-node)(?:\/|$)/;
for (const [name, entry] of Object.entries(lock)) {
  if (!name.includes('node_modules/') || entry.dev || entry.link) continue;
  // Avataaars has separate code and design terms, both checked below.
  if (name !== 'node_modules/@dicebear/avataaars') {
    const licences = slideLicences.get(`${name}@${entry.version} ${entry.license}`) ?? [entry.license];
    assert(licences.every(licence => allowed.has(licence)), 'Review package licence for ' + name + ' (' + entry.license + ')');
  }
  assert(!native.test(name), 'Node-only image or inference runtime in production dependencies: ' + name);
}

const dist = process.argv[2] || 'apps/web/dist';
const notices = readFileSync(join(dist, 'third-party-notices.txt'), 'utf8');
assert(notices.includes(transformers + ' ' + version + ' (Apache-2.0)'), 'Missing browser Transformers notice.');
assert(notices.includes('Free for personal and commercial use (https://avataaars.com/)'), 'Missing Avataaars design terms.');
assert(notices.includes('Florian Körner') && /# Code[\s\S]{0,120}MIT License/.test(notices), 'Missing DiceBear source licence.');
assert(notices.includes('Microsoft Corporation') && notices.includes('onnxruntime-web'), 'Missing ONNX Runtime notice.');

for (const [name, entry] of Object.entries(lock)) {
  if (!name.endsWith('/onnxruntime-common')) continue;
  assert(entry.license === 'MIT' && notices.includes('onnxruntime-common ' + entry.version + ' (MIT)'), 'Missing ONNX Runtime Common notice.');
}
const revision = '8d85527a010e294a26b274749f74294b2a32cec5';
const upstream = 'https://github.com/microsoft/onnxruntime/blob/' + revision + '/ThirdPartyNotices.txt';
const expected = '143764b952fdb1a7c69ce653bfba74a7744d6a8a573bfb73e235fba356c83de3';
const original = readFileSync('scripts/licenses/onnxruntime-third-party.txt');
assert.equal(createHash('sha256').update(original).digest('hex'), expected, 'Unexpected ONNX Runtime consolidated notice.');
assert(notices.includes(upstream + '\n\n' + original.toString('utf8')), 'Missing ONNX Runtime consolidated notice.');

let speech = false;
let writing = false;
const nodeOnly = /libvips|@img\/sharp-|transformers\.node\.[cm]js|node_modules\/sharp\/|["'](?:onnxruntime-node|sharp)(?:\/|["'])/i;
for (const name of readdirSync(dist, { recursive: true })) {
  assert(!native.test(name.replaceAll('\\', '/')) && !/\.(?:node|dll|dylib|so)(?:\.\d+)*$/i.test(name), 'Native Node library in the website: ' + name);
  if (!/\.m?js$/.test(name)) continue;
  const source = readFileSync(join(dist, name), 'utf8');
  assert(!nodeOnly.test(source), 'Unexpected Node-only import in ' + name);
  if (name.includes('transcribe-worker') && source.includes('whisper-tiny')) speech = true;
  if (name.includes('worker-') && source.includes('SmolLM2-360M')) writing = true;
}
assert(speech && writing, 'Expected both the transcription and writing workers in the website.');
console.log('Browser distribution verified. Both workers and their credits are present. Node-only Sharp and ONNX dependencies are excluded.');
