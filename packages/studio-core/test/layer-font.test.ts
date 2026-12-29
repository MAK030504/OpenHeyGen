import { expect, test } from 'vitest';
import { prepareBrand } from '../src/brand-fonts.ts';
import { FRAME_FONT_FAMILY, layerFont } from '../src/compose.ts';

test('automatic title, body and label roles use the brand unless overridden per layer', async () => {
  const id = 'orchard';
  await prepareBrand({ id, name: id, createdAt: 1, colors: [], logoAssetId: null, fonts: {
    Body: { id:'b',name:'Arial' }, Title: { id:'t',name:'Georgia' }, Label: { id:'l',name:'Verdana' },
  } });
  const regular = { weight:400, size:32 } as const;
  expect(layerFont(id, regular)).toMatch(/^Arial,/);
  expect(layerFont(id, { ...regular, size:54 })).toMatch(/^Georgia,/);
  expect(layerFont(id, { ...regular, weight:800 })).toMatch(/^Georgia,/);
  expect(layerFont(id, { ...regular, size:20 })).toMatch(/^Verdana,/);
  expect(layerFont(id, { ...regular, font:'Label' })).toMatch(/^Verdana,/);
  expect(layerFont(id, { ...regular, font:'Studio' })).toBe(FRAME_FONT_FAMILY);
  expect(layerFont(id, { ...regular, font:'Mono' })).toBe('monospace');
  expect(layerFont(id, { ...regular, font:'Serif' })).toBe('serif');
  expect(layerFont(null, { ...regular, font:'Body' })).toBe(FRAME_FONT_FAMILY);
});
