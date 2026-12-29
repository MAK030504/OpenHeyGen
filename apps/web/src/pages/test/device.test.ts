import { expect, test } from 'vitest';
import type { ImageRunnerStatus } from '@openheygen/contracts';
import { installed, launchPair, modelLabel } from '../../lib/device.ts';

const host='http://127.0.0.1:8099';
const launch={origin:'http://127.0.0.1:9889',token:'opaque'};
test('a launcher session is accepted only on an explicit loopback origin',()=>{
  expect(launchPair(host,launch)).toEqual(launch);
  for (const source of ['https://example.org','http://localhost:8099','null']) expect(launchPair(source,launch)).toBeUndefined();
  for (const origin of ['http://127.0.0.1:5123/a','https://example.org','http://127.0.0.1:99999','http://127.0.0.1:9889@localhost'])
    expect(launchPair(host,{...launch,origin})).toBeUndefined();
  expect(launchPair(host,{...launch,token:'  '})).toBeUndefined();
});
test('an installed recommended model wins automatically, manual selection wins when valid',()=>{
  const status={comfy:true,models:['other','recommended'],recommendation:{installed:true,name:'recommended'}} as ImageRunnerStatus;
  expect(installed(status)).toBe('recommended');
  expect(installed(status,'other')).toBe('other');
  expect(installed({...status,models:['other']})).toBe('other');
  expect(installed({...status,comfy:false})).toBe('');
  expect(installed({...status,models:[]})).toBe('');
});
test('friendly names omit paths and extensions',()=>{
  expect(modelLabel('sd_xl_base_1.0.safetensors')).toBe('SDXL Base');
  expect(modelLabel('my folder/Soft_color.safetensors')).toBe('Soft color');
});
