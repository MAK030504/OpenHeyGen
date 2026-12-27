// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { spokenText } from '../slides/build.ts';
import { readPptx } from '../slides/pptx.ts';

/** A small zip, written by hand. deflate picks which entries are compressed. */
async function zip(entries: Array<[string, string]>, deflate = true): Promise<Uint8Array> {
  const files: number[] = []; const index: number[] = [];
  const le = (value: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (value >>> (8 * i)) & 0xff);
  for (const [name, body] of entries) {
    const n = [...new TextEncoder().encode(name)]; const raw = new TextEncoder().encode(body);
    const data = deflate ? new Uint8Array(await new Response(new Response(raw).body!.pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) : raw;
    index.push(...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), ...le(0, 2), ...le(deflate ? 8 : 0, 2), ...le(0, 8), ...le(data.length, 4), ...le(raw.length, 4), ...le(n.length, 2), ...le(0, 12), ...le(files.length, 4), ...n);
    files.push(...le(0x04034b50, 4), ...le(20, 2), ...le(0, 2), ...le(deflate ? 8 : 0, 2), ...le(0, 8), ...le(data.length, 4), ...le(raw.length, 4), ...le(n.length, 2), ...le(0, 2), ...n, ...data);
  }
  return new Uint8Array([...files, ...index, ...le(0x06054b50, 4), ...le(0, 4), ...le(entries.length, 2), ...le(entries.length, 2), ...le(index.length, 4), ...le(files.length, 4), ...le(0, 2)]);
}
const rels = (...r: Array<[string, string, string]>) => `<Relationships>${r.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const shape = (type: string, ...lines: string[]) => `<p:sp><p:nvSpPr><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:txBody>${lines.map((l) => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
const page = (body: string, more = '') => `<p:sld xmlns:p="urn:p" xmlns:a="urn:a" xmlns:r="urn:r" ${more}>${body}</p:sld>`;
const deck: Array<[string, string]> = [
  ['ppt/presentation.xml', '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/><p:sldId id="258" r:id="rId3"/></p:sldIdLst></p:presentation>'],
  ['ppt/_rels/presentation.xml.rels', rels(['rId1', 'slide', 'slides/slide1.xml'], ['rId2', 'slide', 'slides/slide2.xml'], ['rId3', 'slide', 'slides/slide3.xml'])],
  ['ppt/slides/slide1.xml', page(shape('body', 'Fast', 'Free &amp; open') + shape('sldNum', '7'))],
  ['ppt/slides/slide2.xml', page(shape('ctrTitle', 'Welcome'))],
  ['ppt/slides/_rels/slide2.xml.rels', rels(['rId1', 'notesSlide', '../notesSlides/notesSlide1.xml'])],
  ['ppt/notesSlides/notesSlide1.xml', page(shape('sldImg', 'no') + shape('body', 'Hello everyone.'))],
  ['ppt/slides/slide3.xml', page(shape('title', 'Hidden'), 'show="0"')],
];

test.each([true, false])('slides come in the order of the presentation, with their notes (compressed: %s)', async (deflate) => {
  const slides = await readPptx(await zip(deck, deflate));
  expect(slides.map((s) => [s.title, s.lines, s.notes])).toEqual([['Welcome', [], 'Hello everyone.'], ['', ['Fast', 'Free & open'], '']]);
  expect(slides.map(spokenText)).toEqual(['Hello everyone.', 'Fast. Free & open.']);
});

test('says when a file is not a presentation', async () => {
  await expect(readPptx(new TextEncoder().encode('%PDF-1.7 not a zip file at all'))).rejects.toThrow(/not a PowerPoint/);
  await expect(readPptx(await zip([['word/document.xml', '<d/>']]))).rejects.toThrow(/Save it as .pptx/);
});
