/** Reads the files of a zip archive in the browser. Only what office files use: stored and deflated entries. */
const MAX_ENTRY = 40 * 1024 * 1024;

export type ZipFiles = Map<string, () => Promise<Uint8Array>>;

export function openZip(bytes: Uint8Array): ZipFiles {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bad = () => new Error('This file is damaged or is not a PowerPoint file.');
  let end = bytes.length - 22;
  while (end >= 0 && bytes.length - end <= 66_000 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) throw bad();
  const files: ZipFiles = new Map(); const names = new TextDecoder();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw bad();
    const method = view.getUint16(at + 10, true); const size = view.getUint32(at + 20, true); const local = view.getUint32(at + 42, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    files.set(name, async () => {
      if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw bad();
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      if (method === 0 && data.length <= MAX_ENTRY) return data;
      if (method !== 8) throw bad();
      return inflate(data);
    });
  }
  return files;
}
/** Stops at the limit, so a tiny file cannot unpack into all of memory. */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(data.slice()); c.close(); } });
  const reader = source.pipeThrough(new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>).getReader();
  const parts: Uint8Array[] = []; let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > MAX_ENTRY) { await reader.cancel(); throw new Error('A part of this file is too large to open.'); }
    parts.push(value);
  }
  const out = new Uint8Array(length); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
