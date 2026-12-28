/** The browser enforces CORS. Read only the requested resource without credentials or redirects. */
export async function publicFile(value: string, limit: number, signal: AbortSignal) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Use a direct HTTPS address without credentials.');
  const res = await fetch(url, { signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' }).catch(() => {
    throw Error('The site blocked access. Save the file and upload it locally.');
  });
  if (!res.ok || !res.body) throw Error('Cannot read the file. Check its address or upload it locally.');
  const reader = res.body.getReader(),
    chunks: BlobPart[] = [];
  let count = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    count += next.value.byteLength;
    if (count > limit * 1024 ** 2) {
      await reader.cancel();
      throw Error(`Choose a file up to ${limit} MB.`);
    }
    chunks.push(new Uint8Array(next.value));
  }
  return new Blob(chunks, { type: res.headers.get('content-type')?.split(';')[0] ?? '' });
}
