import { setTimeout as wait } from 'node:timers/promises';

const comfy = new URL(process.env.COMFYUI_URL || 'http://127.0.0.1:8188');
if (!['localhost','127.0.0.1','[::1]'].includes(comfy.hostname) || comfy.protocol !== 'http:') throw Error('COMFYUI_URL must be a local HTTP address.');
export const comfyOrigin = comfy.origin;

export const json = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
function deadline(ms, signal) {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}
export async function request(url, options = {}, ms = 30000) {
  const res = await fetch(url, { ...options, signal: deadline(ms, options.signal), redirect: 'error' });
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw Object.assign(Error(new URL(url).hostname + ' returned HTTP ' + res.status), { status: res.status });
  }
  return res.json();
}

export async function readImage(url, localOrigin, signal) {
  const u = new URL(url);
  if (localOrigin && u.origin !== localOrigin) throw Error('Unrecognized local output host.');
  if (!localOrigin && (u.protocol !== 'https:' || u.username || u.password || u.port || !/(^|\.)(fal\.media|replicate\.delivery|imagine\.art|imagineart\.ai)$/.test(u.hostname))) throw Error('Unrecognized provider output host.');
  signal?.throwIfAborted();
  const r = await fetch(u, { redirect: 'error', signal: deadline(60000, signal) });
  const mime = r.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (!r.ok || !/^image\/(png|jpeg|webp)$/.test(mime)) {
    await r.body?.cancel().catch(() => {});
    throw Error('Expected a PNG, JPEG or WebP result.');
  }
  const chunks = [];
  let size = 0;
  for await (const c of r.body) {
    size += c.length;
    if (size > 32 * 1024 * 1024) throw Error('Result exceeds 32 MiB.');
    chunks.push(c);
  }
  if (!size) throw Error('The image file was empty.');
  return 'data:' + mime + ';base64,' + Buffer.concat(chunks).toString('base64');
}

export function authenticatedApi(origin, authorization, { signal, resume, submitting } = {}) {
  let canSubmit = resume === undefined;
  return (path, body) => {
    signal?.throwIfAborted();
    const url = new URL(path, origin);
    if (url.origin !== origin || url.username || url.password) throw Error('Unrecognized provider API host.');
    if (body && !canSubmit) throw Error('This request has already been sent.');
    if (body) {
      canSubmit = false;
      submitting?.();
    }
    // An in-flight paid submission may already have been accepted. Let its
    // response supply the ticket even if the page closes. Abort all reads.
    const opts = body ? json(body) : { signal };
    return request(url.href, { ...opts, headers: { ...opts.headers, Authorization: authorization } }, 120000);
  };
}

export async function poll(provider, id, pause, status, { signal, accepted } = {}) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw Error('Unknown job ID. Check provider history.');
  accepted?.(id);
  for (let i = 0; i < 180; i++) {
    await wait(pause, undefined, { signal });
    const job = await status(id);
    if (typeof job?.status !== 'string') throw Error('Missing status for the submitted image.');
    const returnedId = provider === 'fal' ? job.request_id : job.id;
    if (returnedId !== undefined && returnedId !== id) throw Error('The provider returned a different image job.');
    const phase = job.status.toLowerCase();
    const complete = ['succeeded', 'completed'].includes(phase);
    if (['failed', 'canceled', 'cancelled', 'aborted'].includes(phase) || (complete && (job.error || job.error_type))) {
      throw Object.assign(Error(provider + ' job ' + id + ' did not complete.'), { terminal: true });
    }
    if (complete) return job;
    if (!['pending', 'processing', 'starting', 'in_queue', 'in_progress'].includes(phase))
      throw Error('The provider did not report progress.');
  }
  throw Error('Check provider history for ' + id + ' before retrying.');
}
