import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { Imagine, ImagineError } from '@imagineartofficial/sdk';

const uuid = value => typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const mime = header => header?.split(';')[0].trim().toLowerCase();
const maxFileBytes = 100 * 1024 * 1024;
const storageHosts = new Set(['asset.imagine.art', 'cdn.imagine.art']);
const failed = 'ImagineArt could not finish this generation and refunded its credits. Try changing the prompt, media or settings.';

// Only messages constructed here are safe to return. SDK errors can contain credentials or signed links.
class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(req, limit) {
  const tooLarge = new Problem(413, limit === maxFileBytes
    ? 'Choose a file up to 100 MB.' : 'The settings are too large. Shorten the text or use fewer references.');
  if (Number(req.headers['content-length']) > limit) throw tooLarge;
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw tooLarge;
    chunks.push(chunk);
  }
  if (!size) throw new Problem(400, 'The request was empty. Try again with your settings or file.');
  return Buffer.concat(chunks, size);
}

async function settings(req) {
  if (mime(req.headers['content-type']) !== 'application/json') throw new Problem(415, 'Send the settings as JSON.');
  const body = await readBody(req, 1024 * 1024);
  let data;
  try { data = JSON.parse(body.toString()); } catch { /* invalid settings */ }
  if (!object(data)) throw new Problem(400, 'The settings could not be read. Check them and try again.');
  return data;
}

async function upload(req, client, signal) {
  const contentType = mime(req.headers['content-type']);
  if (!/^(image|video|audio)\/[a-z0-9.+-]+$/.test(contentType)) {
    throw new Problem(415, 'Choose an image, video or audio file.');
  }
  const { id, url } = await client.files.upload(await readBody(req, maxFileBytes), { contentType, wait: false, signal });
  if (!uuid(id) || url !== 'https://asset.imagine.art/processed/' + id) {
    throw new Problem(502, 'ImagineArt did not confirm the upload. Try uploading again.');
  }
  // SDK 0.1.0 treats any state other than pending as final, including processing.
  const timeout = AbortSignal.timeout(60_000);
  const polling = AbortSignal.any([signal, timeout]);
  try {
    for (;;) {
      await wait(2000, undefined, { signal: polling });
      let file;
      try { file = await client.files.status(id, { signal: polling }); }
      catch (error) {
        if (error instanceof ImagineError && error.status === 500) continue; // Still processing.
        throw error;
      }
      if (file.id !== id) throw new Problem(502, 'ImagineArt returned the wrong upload. Try uploading again.');
      if (file.status === 'finished') return { url };
      if (file.status === 'error') throw new Problem(422, 'ImagineArt could not process this file. Choose a different one.');
    }
  } catch (error) {
    if (timeout.aborted) throw new Problem(504, 'ImagineArt is still preparing the file. Try again in a minute.');
    throw error;
  }
}

async function generation(client, id, signal) {
  if (!uuid(id)) throw new Problem(400, 'Check the ImagineArt generation ID.');
  const result = await client.generations.get(id, { signal });
  if (result?.id !== id || !['pending', 'processing', 'completed', 'failed'].includes(result.status)) {
    throw new Problem(502, 'ImagineArt did not confirm the status. Check this generation again.');
  }
  return result;
}

function draftSeconds(result) {
  if (result.status !== 'completed') {
    throw new Problem(409, result.status === 'failed' ? failed : 'Wait for the original draft to finish, then check its length again.');
  }
  const duration = result.input?.duration;
  const seconds = typeof duration === 'string' && /^\d+$/.test(duration) ? Number(duration) : duration;
  if ((result.type && result.type !== 'video') || !Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new Problem(422, 'ImagineArt did not report a video length for this ID. Choose a completed draft with a saved duration.');
  }
  return seconds;
}

async function download(res, file, signal) {
  // Re-read the signed link from the authenticated generation. Never accept a download URL from the page.
  const url = URL.parse(file.url);
  if (url?.protocol !== 'https:' || !storageHosts.has(url.hostname) || url.port || url.username || url.password) {
    throw new Problem(502, 'This result is outside ImagineArt storage. Download it from your ImagineArt account.');
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(300_000)]) });
  const type = mime(response.headers.get('content-type'));
  if (!response.ok || !response.body || !/^(image\/(png|jpeg|webp|avif|gif)|video\/(mp4|webm|quicktime|x-m4v))$/.test(type)) {
    await response.body?.cancel();
    throw new Problem(502, 'The result could not be downloaded. Try opening it again from your ImagineArt account.');
  }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  await pipeline(response.body, res, { signal });
}

async function replacement(client, model, signal) {
  const read = { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) };
  let cursor;
  do {
    const page = await client.models.list({ cursor, limit: 100 }, read);
    const entry = page.data.find(item => item.id === model);
    if (entry) return entry.replaced_by;
    cursor = page.pagination?.next_cursor;
  } while (cursor);
}

async function explain(error, client, model, signal, res) {
  const status = error instanceof ImagineError ? error.status : undefined;
  if (model && (!status || status < 400 || status >= 500)) {
    return [status >= 500 ? status : 502, {
      error: 'ImagineArt may already have accepted and charged for this generation. Check your account before sending it again.',
      unconfirmed: true
    }];
  }
  if (error instanceof Problem) return [error.status, { error: error.message }];
  if (status === 410 && model) {
    const next = await replacement(client, model, signal).catch(() => null);
    if (typeof next === 'string' && /^[\w.-]{1,160}$/.test(next)) {
      return [410, { error: 'ImagineArt retired this model. Choose ' + next + ' instead.' }];
    }
  }
  if (status === 429 && Number.isFinite(error.retryAfterMs)) {
    const seconds = Math.max(1, Math.ceil(error.retryAfterMs / 1000));
    res.setHeader('Retry-After', String(seconds));
    res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
    return [429, { error: 'ImagineArt is busy. Try again in ' + seconds + (seconds === 1 ? ' second.' : ' seconds.') }];
  }
  const code = error?.code ?? error?.body?.code;
  const messages = {
    400: 'ImagineArt could not use these settings. Check the selected model, fields and media links.',
    401: 'ImagineArt rejected the key. Check it or create a new one and restart the runner.',
    402: [1210, '1210'].includes(code)
      ? 'Your ImagineArt spending limit was reached. Ask your organization to raise the limit.'
      : [1101, '1101'].includes(code)
        ? 'Your ImagineArt balance is too low. Add credits or choose a cheaper model.'
        : 'Check your ImagineArt credit balance and spending limit before trying again.',
    403: 'Your organization blocked this request. Check the allowed addresses, origins and models for this key.',
    404: 'ImagineArt could not find this item. Check that the key belongs to the same organization.',
    410: 'ImagineArt retired this model. Refresh the model list and choose another.',
    422: 'ImagineArt rejected the content or settings. Change the prompt, files or settings. You were not charged.',
    429: 'Too many ImagineArt requests are running. Wait a moment and try again.',
    451: 'ImagineArt refused this content. Try a different prompt or file.'
  };
  return [status >= 400 && status < 600 ? status : 502, {
    error: messages[status] ?? 'Could not reach ImagineArt. Check your connection and try again.'
  }];
}

export async function imagineRequest(req, res, env, reply) {
  const key = env.IMAGINEART_API_KEY?.trim();
  if (!key) return reply(401, { error: 'Set IMAGINEART_API_KEY on this computer and restart the runner.' });
  const client = new Imagine({ apiKey: key, baseURL: 'https://api.imagine.art/v1', maxRetries: 0 });
  const controller = new AbortController();
  const abort = () => controller.abort();
  const { signal } = controller;
  res.once('close', abort);
  let submitting;
  try {
    if (req.method === 'GET' && req.url === '/imagine/check') {
      const page = await client.generations.list({ limit: 1 }, { signal });
      if (!Array.isArray(page.data)) throw new Problem(502, 'ImagineArt did not confirm your account. Try again later.');
      return reply(200, { ok: true });
    }
    if (req.method !== 'POST' || !['/imagine/upload', '/imagine/submit', '/imagine/status', '/imagine/download', '/imagine/draft'].includes(req.url)) {
      return reply(404, { error: 'Unknown ImagineArt request.' });
    }
    if (req.url === '/imagine/upload') return reply(200, await upload(req, client, signal));
    const data = await settings(req);
    if (req.url === '/imagine/submit') {
      if (data.confirmed !== true || data.rights !== true) {
        return reply(400, { error: 'Confirm the cost and your permission to use the media before generating.' });
      }
      const { model, type, input } = data;
      if (!['image', 'video'].includes(type) || typeof model !== 'string' || !model.trim() || !object(input)) {
        return reply(400, { error: 'Choose a model and review its settings.' });
      }
      submitting = model;
      const job = await client[type].generate({ model, input }, { wait: false, signal });
      if (!uuid(job?.id)) throw new Error('Missing generation ID');
      return reply(202, { id: job.id });
    }
    const result = await generation(client, data.id, signal);
    if (req.url === '/imagine/draft') return reply(200, { seconds: draftSeconds(result) });
    const { status } = result;
    const files = [result.images, result.videos].filter(Array.isArray).flat().filter(file => typeof file?.url === 'string');
    if (status === 'completed' && !files.length) {
      throw new Problem(502, 'ImagineArt finished the generation but returned no file. Check this generation again.');
    }
    if (req.url === '/imagine/status') {
      return reply(200, { status, count: files.length, ...(status === 'failed' && { error: failed }) });
    }
    if (status !== 'completed') return reply(409, { error: status === 'failed' ? failed : 'Wait for the generation to finish.' });
    if (!Number.isSafeInteger(data.index) || data.index < 0 || data.index >= files.length) {
      return reply(400, { error: 'Choose an available result to download.' });
    }
    await download(res, files[data.index], signal);
  } catch (error) {
    if (signal.aborted || res.destroyed) return;
    if (res.headersSent) return res.destroy();
    const [status, body] = await explain(error, client, submitting, signal, res);
    if (!signal.aborted) return reply(status, body);
  } finally {
    res.off('close', abort);
  }
}
