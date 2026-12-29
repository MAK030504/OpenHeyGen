import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {build} from 'vite';
import {assets,revision,root,modelId} from '../apps/web/src/lib/writer/model.js';

const input=resolve('apps/web/src/lib/writer/client.js');
const result=await build({configFile:false,logLevel:'error',build:{
  write:false,rollupOptions:{input,preserveEntrySignatures:'strict'},
}});
const chunks=[result].flat().flatMap(r=>r.output);
const entry=chunks.find(c=>c.isEntry);
assert(entry?.exports?.includes('writeLocal'));
assert(chunks.some(c=>c.fileName.endsWith('.wasm')),'WASM runtime was not bundled');
const sources=chunks.flatMap(c=>Object.keys(c.modules??{}));
assert(!sources.some(s=>s.includes('/packages/') || s.includes('/apps/web/src/pages/') || s.includes('/node_modules/react/')));
assert.equal(Object.values(assets).reduce((n,[size])=>n+size,0),366673969);
assert.match(revision,/^[a-f0-9]{40}$/);
assert.equal(root,'https://huggingface.co/'+modelId+'/resolve/'+revision+'/');
console.log('Standalone writer and WASM worker compiled without any studio packages.');
