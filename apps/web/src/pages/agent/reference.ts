/** Only browser-readable plain text. Never load scripts or send cookies to a reference. */
export async function readLink(address: string, signal: AbortSignal) {
  const url = new URL(address);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Enter an HTTPS link without credentials.');
  const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal });
  if (!res.ok || !res.body || !/^text\/(?:plain|markdown|vtt)\b/i.test(res.headers.get('content-type') ?? ''))
    throw Error('Choose a direct link to a public text file.');
  const reader = res.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 1024 * 1024) {
      await reader.cancel();
      throw Error('Choose a text file up to 1 MB.');
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return new File([text + decoder.decode()], url.hostname + '.txt', { type: 'text/plain' });
}
