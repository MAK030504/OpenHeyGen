import { expect, test } from 'vitest';
import { outputSize, sizeError } from './detail.ts';
import { frameMix } from '../common/process-frames.ts';
import { visionModels } from '../common/vision-models.ts';

const sample = {blob:new Blob(),name:'still',video:false,width:1280,height:720,seconds:0};
test('neural enlargement only offers real resolution increases in the trained range',()=>{
  expect(outputSize(sample,'3×')).toEqual({width:3840,height:2160});
  expect(sizeError(sample,'Original size',true)).toMatch(/above/);
  expect(sizeError(sample,'8K',true)).toMatch(/three times/);
  expect(sizeError({...sample,video:true},'4K',true)).toBe('');
  expect(sizeError({...sample,video:true,width:1280,height:1280},'3×',true)).toMatch(/4K/);
  expect(sizeError({...sample,video:true},'8K',false)).toMatch(/4K/);
  for (const {url,sha256} of Object.values(visionModels)) {
    expect(url).toMatch(/githubusercontent\.com\/media\/onnx\/models\/[a-f0-9]{40}\//);
    expect(sha256).toMatch(/^[a-f0-9]{64}$/);
  }
});
test('frame interpolation follows the source clock and holds the last frame',()=>{
  const frames=[0,.04,.1,.2];
  expect(frameMix(frames,0,0)).toBe(0);
  expect(frameMix(frames,1,.07)).toBeCloseTo(.5);
  expect(frameMix(frames,2,.19)).toBeCloseTo(.9);
  expect(frameMix(frames,3,.4)).toBe(0);
});
