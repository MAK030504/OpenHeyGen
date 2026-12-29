/** Writes the licences of everything bundled into the page. With --check it only fails when the file is out of date. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const OUT = 'apps/web/public/third-party-notices.txt';
/** What ends up in the built page. Build and test tools are not shipped, so they are not listed. */
const bundled = ['img-comparison-slider','@met4citizen/talkinghead','three','@casl/ability','@ucast/core','@ucast/js','@ucast/mongo','@ucast/mongo2js','signalsmith-stretch','react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/albert-sans', '@fontsource-variable/outfit', 'driver.js', 'fflate', 'i18next', 'mustache', 'use-undo', 'idb-keyval', 'zod', 'read-excel-file', 'write-excel-file', 'saxen', 'worker-f', '@dagrejs/graphlib', 'fuse.js', 'pdfjs-dist', '@dicebear/core', '@dicebear/avataaars', 'mp4-muxer','webm-muxer','mp4box','pica','papaparse','glur','multimath','@huggingface/transformers','@huggingface/jinja','@huggingface/tokenizers','onnxruntime-web','@sapphi-red/speex-preprocess-wasm', 'minisearch','@tweenjs/tween.js','parse5','entities'];
const slidePackages = ['pptxgenjs', 'reveal.js'];
const known = new Set([...bundled, ...slidePackages]);
for (const [name] of Object.entries(JSON.parse(readFileSync('apps/web/package.json', 'utf8')).dependencies ?? {}).concat(Object.entries(JSON.parse(readFileSync('packages/ui-theme/package.json', 'utf8')).dependencies ?? {}),Object.entries(JSON.parse(readFileSync('packages/studio-core/package.json','utf8')).dependencies ?? {})))
  if (!name.startsWith('@openheygen/') && !known.has(name)) { console.error(`Add ${name} to scripts/notices.mjs, because it is shipped in the page.`); process.exit(1); }

const parts = bundled.map((name) => {
  const { license, version } = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
  const notice = name.startsWith('@ucast/') ? readFileSync(`node_modules/${name}/NOTICE`, 'utf8').trim() + '\n\n' : '';
  return `${name} ${version} (${license})\n\n${notice}${readFileSync(name==='signalsmith-stretch'?'scripts/licenses/signalsmith-stretch.txt':name==='@sapphi-red/speex-preprocess-wasm'?'scripts/licenses/speex.txt':name==='onnxruntime-web'?'scripts/licenses/onnxruntime.txt':`node_modules/${name}/${name === 'idb-keyval' ? 'LICENCE' : name === 'driver.js' ? 'license' : name === 'minisearch' ? 'LICENSE.txt' : 'LICENSE'}`, 'utf8').replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim()}\n`;
});
// Includes the upstream commits and notices of the code bundled into each distribution.
const slideNotices = readFileSync('apps/web/src/pages/slides/NOTICES.txt', 'utf8').replace(/\r\n/g, '\n').trim();
for (const name of slidePackages) {
  const {version} = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
  if (!slideNotices.includes(`${name} ${version} (MIT)`)) throw Error(`Refresh the source and licence for ${name} ${version} in slides/NOTICES.txt`);
}
parts.push(slideNotices+'\n');
for (const [name,notice] of [
  ['OpenFal media export adapter (adapted), Apache-2.0','openfal'],
  ['OpenFal subject worker (adapted), including rembg preprocessing (MIT), https://github.com/danielgatis/rembg','rembg'],
  ['U²-Net by Xuebin Qin and contributors (Apache-2.0) via https://huggingface.co/nfa04/u2netp-onnx','u2net'],
  ['OpenHiggsfield browser-studio speech worker (adapted), Kokoro-82M and its English token vocabulary (Apache-2.0)','kokoro'],
  ['Hugging Face SmolLM2-360M-Instruct (Apache-2.0), local writing model','smollm2'],
  ['AnticPan mini-pixel-art (MIT), local ONNX sampling and model weights','mini-pixel-art'],
  ['CMUdict pronunciation dictionary, Carnegie Mellon University, revision 74790861','cmudict'],
  ['massless by Chuck Crawley (MIT), adapted model download and verification code','massless'],
]) parts.push(name+'\n\n'+readFileSync('scripts/licenses/'+notice+'.txt','utf8').replace(/[ \t]+$/gm,'').trim()+'\n');
// The browser Workers use both the Web package and the shared Tensor APIs.
// Include the original consolidated notice even though it lists optional builds.
const commonPackages = Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)
  .filter(([path]) => path.endsWith('/onnxruntime-common'))
  .map(([, entry]) => 'onnxruntime-common ' + entry.version + ' (' + entry.license + ')');
const revision = readFileSync('node_modules/onnxruntime-web/__commit.txt', 'utf8').trim();
const source = 'https://github.com/microsoft/onnxruntime/blob/' + revision + '/ThirdPartyNotices.txt';
parts.push([...commonPackages, '', readFileSync('scripts/licenses/onnxruntime.txt', 'utf8').trim(), ''].join('\n'));
parts.push('Microsoft ONNX Runtime consolidated notices for all builds\n' + source + '\n\n' +
  readFileSync('scripts/licenses/onnxruntime-third-party.txt', 'utf8'));
const text = `This page includes the following work by other people.\n\n${parts.join(`\n${'-'.repeat(72)}\n\n`)}`;
if (process.argv.includes('--check')) {
  let now = ''; try { now = readFileSync(OUT, 'utf8'); } catch { /* reported below */ }
  if (now !== text) { console.error('Third-party notices are out of date. Run: npm run notices'); process.exit(1); }
  console.log('Third-party notices OK');
} else { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, text); console.log(`Wrote ${OUT}`); }
