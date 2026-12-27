/** Takes the text, speaker notes and largest picture of every slide out of a .pptx file. The design of a slide is not read. */
import { openZip, type ZipFiles } from './zip.ts';

export interface Slide { title: string; lines: string[]; notes: string; picture: { name: string; type: string; bytes: Uint8Array } | null }
export const SLIDE_LIMIT = 100;
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

async function xml(files: ZipFiles, path: string): Promise<Document | null> {
  const read = files.get(path); if (!read) return null;
  return new DOMParser().parseFromString(new TextDecoder().decode(await read()), 'application/xml');
}
/** Elements by their name without the prefix. */
const all = (node: Document | Element, name: string): Element[] => [...node.getElementsByTagName('*')].filter((e) => e.localName === name);
const attr = (e: Element | undefined, name: string): string => [...(e?.attributes ?? [])].find((a) => a.name === name || (name === 'r:id' && a.localName === 'id' && a.prefix !== null))?.value ?? '';

interface Rel { id: string; type: string; target: string }
/** The links of one part, with targets as paths inside the archive. */
async function relations(files: ZipFiles, path: string): Promise<Rel[]> {
  const cut = path.lastIndexOf('/'); const folder = path.slice(0, cut);
  const doc = await xml(files, `${folder}/_rels/${path.slice(cut + 1)}.rels`);
  return doc ? all(doc, 'Relationship').filter((r) => attr(r, 'TargetMode') !== 'External').map((r) => {
    const target = attr(r, 'Target');
    const parts = target.startsWith('/') ? [] : folder.split('/');
    for (const step of target.split('/')) { if (step === '..') parts.pop(); else if (step && step !== '.') parts.push(step); }
    return { id: attr(r, 'Id'), type: attr(r, 'Type').split('/').pop()!, target: parts.join('/') };
  }) : [];
}
const paragraphs = (shape: Element): string[] => all(shape, 'p').map((p) => all(p, 't').map((t) => t.textContent ?? '').join('').replace(/\s+/g, ' ').trim()).filter(Boolean);
const placeholder = (shape: Element): string | null => { const ph = all(shape, 'ph')[0]; return ph ? attr(ph, 'type') || 'body' : null; };

export async function readPptx(bytes: Uint8Array): Promise<Slide[]> {
  const files = openZip(bytes);
  const main = await xml(files, 'ppt/presentation.xml');
  if (!main) throw new Error('This is not a PowerPoint file. Save it as .pptx and try again. PDF and old .ppt files are not read.');
  const links = new Map((await relations(files, 'ppt/presentation.xml')).map((r) => [r.id, r.target]));
  const paths = all(main, 'sldId').map((s) => links.get(attr(s, 'r:id'))).filter((p): p is string => Boolean(p));
  if (!paths.length) throw new Error('This presentation has no slides.');
  if (paths.length > SLIDE_LIMIT) throw new Error(`This presentation has ${paths.length} slides. Split it: up to ${SLIDE_LIMIT} can be read at once.`);
  const slides: Slide[] = [];
  for (const path of paths) {
    const doc = await xml(files, path); if (!doc) continue;
    // A hidden slide is left out of a slide show, so it is left out here too.
    if (attr(doc.documentElement, 'show') === '0') continue;
    const rels = await relations(files, path);
    let title = ''; const lines: string[] = [];
    for (const shape of [...all(doc, 'sp'), ...all(doc, 'graphicFrame')]) {
      const kind = placeholder(shape);
      if (kind === 'sldNum' || kind === 'dt' || kind === 'ftr') continue;
      if (kind === 'title' || kind === 'ctrTitle') title = [title, ...paragraphs(shape)].filter(Boolean).join(' ');
      else lines.push(...paragraphs(shape));
    }
    const notesPath = rels.find((r) => r.type === 'notesSlide')?.target;
    const notesDoc = notesPath ? await xml(files, notesPath) : null;
    const notes = notesDoc ? all(notesDoc, 'sp').filter((s) => placeholder(s) === 'body').flatMap(paragraphs).join('\n') : '';
    let picture: Slide['picture'] = null;
    for (const blip of all(doc, 'blip')) {
      const id = [...blip.attributes].find((a) => a.localName === 'embed')?.value;
      const target = rels.find((r) => r.id === id)?.target; const read = target ? files.get(target) : undefined;
      const type = TYPES[target?.split('.').pop()?.toLowerCase() ?? ''];
      if (!read || !type) continue;
      const data = await read();
      if (!picture || data.length > picture.bytes.length) picture = { name: target!.split('/').pop()!, type, bytes: data };
    }
    slides.push({ title, lines, notes, picture });
  }
  return slides;
}
