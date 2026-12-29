import { unzipSync, strFromU8 } from 'fflate';
import { cleanPicture } from '../common/photo.ts';

export interface Slide {
  text: string;
  script: string;
  picture?: Blob;
  page?: boolean;
  seconds?: number;
  pictureLeft?: boolean;
  omissions?: string[];
}
export const maximum = 80;
const count = (n: number) => {
  if (!n || n > maximum) throw Error('Choose a presentation with 1 to 80 pages.');
};
const xml = (buf: Uint8Array) => new DOMParser().parseFromString(strFromU8(buf), 'application/xml');
const tags = (e: Document | Element, name: string) => Array.from(e.getElementsByTagNameNS('*', name));
const paragraphs = (doc: Document) =>
  tags(doc, 'p')
    .filter((p) => {
      const ph = p.closest('sp')?.getElementsByTagNameNS('*', 'ph')[0];
      return !['sldNum', 'dt', 'hdr', 'ftr'].includes(ph?.getAttribute('type') ?? '');
    })
    .map((p) =>
      tags(p, 't')
        .map((t) => t.textContent)
        .join('')
        .trim(),
    )
    .filter(Boolean)
    .join('\n');
const relId = (e: Element, key: string) => e.getAttribute('r:' + key) ?? '';

/** Resolve references only within the archive. Never fetch external targets. */
export async function readPptx(data: Uint8Array, signal: AbortSignal, progress?: (label: string) => void): Promise<Slide[]> {
  let size = 0;
  const entries = unzipSync(data, {
    filter: (f) => {
      if (
        !/^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/|notesSlides\/|media\/.*\.(jpg|png|jpeg|webp)$)/i.test(
          f.name,
        )
      )
        return false;
      size += f.originalSize;
      if (size > 128 * 1024 ** 2) throw Error('This deck is too large. Split it into smaller presentations.');
      return true;
    },
  });
  const relations = (part: string) => {
    const buf = entries[part.replace(/([^/]+)$/, '_rels/$1.rels')];
    const map = new Map<string, string>();
    if (buf)
      for (const link of tags(xml(buf), 'Relationship')) {
        if (link.getAttribute('TargetMode') === 'External') continue;
        const url = new URL(link.getAttribute('Target') ?? '', 'https://archive.invalid/' + part);
        if (url.origin === 'https://archive.invalid') map.set(link.getAttribute('Id') ?? '', url.pathname.slice(1));
      }
    return map;
  };
  const deck = 'ppt/presentation.xml',
    rels = relations(deck);
  if (!entries[deck]) throw Error('Missing presentation. Choose a PPTX file.');
  const order = tags(xml(entries[deck]), 'sldId').map((e) => rels.get(relId(e, 'id')));
  count(order.length);
  const slides: Slide[] = [];
  for (const [index, path] of order.entries()) {
    signal.throwIfAborted();
    progress?.(`Reading slide ${index + 1} of ${order.length}`);
    // Yield between pages so Cancel works even in decks without pictures.
    if (index % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    signal.throwIfAborted();
    if (!path || !entries[path]) throw Error(`Cannot read slide ${index + 1}. Export the presentation to PDF and try again.`);
    const doc = xml(entries[path]),
      links = relations(path);
    const text = paragraphs(doc);
    const notes = [...links.values()].find((p) => p.startsWith('ppt/notesSlides/'));
    const script = notes && entries[notes] ? paragraphs(xml(entries[notes])) || text : text;
    const images = tags(doc, 'blip');
    const media = images
      .map((e) => links.get(relId(e, 'embed')))
      .find((p) => p && entries[p] && /\.(png|webp|jpe?g)$/i.test(p));
    const picture = media
      ? await cleanPicture(
          new Blob([new Uint8Array(entries[media]!)], {
            type: /png$/i.test(media) ? 'image/png' : /webp$/i.test(media) ? 'image/webp' : 'image/jpeg',
          }),
        )
      : undefined;
    if (!text && !picture && !script) throw Error(`Slide ${index + 1} has no supported content. Use PDF for diagrams and charts.`);
    const omissions = [];
    if (images.length > (media ? 1 : 0)) omissions.push('additional or unsupported pictures');
    if (tags(doc, 'chart').length || tags(doc, 'relIds').length) omissions.push('charts or diagrams');
    if (tags(doc, 'tbl').length) omissions.push('table formatting');
    if (tags(doc, 'videoFile').length || tags(doc, 'audioFile').length) omissions.push('embedded audio or video');
    if (tags(doc, 'timing').length || tags(doc, 'transition').length) omissions.push('animations or transitions');
    slides.push({ text, script, picture, ...(omissions.length ? { omissions } : {}) });
  }
  return slides;
}

export async function readDeck(file: File, signal: AbortSignal, progress: (label: string) => void) {
  if (file.size > 50 * 1024 ** 2) throw Error('Use a file under 50 MB.');
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  if (/\.pptx$/i.test(file.name)) return readPptx(data, signal, progress);
  if (!/\.pdf$/i.test(file.name)) throw Error('Choose a PDF or PPTX file.');
  const [pdf, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const job = pdf.getDocument({ data, useWasm: false, maxImageSize: 24_000_000 });
  const slides: Slide[] = [];
  try {
    const doc = await job.promise;
    count(doc.numPages);
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      progress(`Reading page ${i} of ${doc.numPages}`);
      const page = await doc.getPage(i),
        unit = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1600 / Math.max(unit.width, unit.height) });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      const picture = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Cannot paint this PDF page.'))), 'image/jpeg', 0.93),
      );
      const script = (await page.getTextContent()).items
        .flatMap((t) => ('str' in t ? [t.str] : []))
        .join(' ')
        .trim();
      slides.push({ picture, script, text: '', page: true });
      page.cleanup();
    }
    return slides;
  } finally {
    await job.destroy();
  }
}
