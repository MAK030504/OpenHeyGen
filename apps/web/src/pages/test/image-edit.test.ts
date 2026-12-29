import {expect,it} from 'vitest';
import {canEdit,rectangle} from '../../lib/image-edit.ts';
import {providers} from '@openheygen/providers';

it('converts either drag direction to normalized bounds and clips to the image',()=>{
  expect(rectangle(.75,.25,.5,.75)).toEqual({x:.5,y:.25,w:.25,h:.5});
  expect(rectangle(1.2,.5,-.5,1.5)).toEqual({x:0,y:.5,w:1,h:.5});
});

it('accepts only a configured local image editing provider',()=>{
  expect(canEdit(null)).toBe(false);
  for(const adapter of providers){
    const enabled=adapter.imageRunner?.provider==='comfyui';
    expect(canEdit({adapter,credentials:{model:'Installed'}})).toBe(enabled);
    expect(canEdit({adapter,credentials:{}})).toBe(false);
  }
});
