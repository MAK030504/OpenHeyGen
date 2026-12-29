/** Paid work always goes through the paired launcher. This module never sees an API key. */
import type { Estimate, ProviderAdapter, ProviderErrorCode, RunContext } from '@openheygen/contracts';
import { at, checked, createClient, isGone, jobGone, poll, secretFrom, setting, submit, textAt, type Client } from '../http.ts';
import { imageRunners } from './image-runner.ts';
import { estimateImagineModel, officialProvider, savedImagineModels, validateImagineInput, type ImagineModel } from './imagineart-sdk.ts';

export const officialProviderId = 'imagineart';
const ID = officialProviderId;
const NAME = officialProvider;
const connection = imageRunners.find(p => p.imageRunner?.provider === ID)!;
const errorCodes: Record<number, ProviderErrorCode> = {
  401: 'auth', 402: 'balance', 403: 'auth', 408: 'timeout', 410: 'unsupported', 422: 'rejected', 429: 'rate-limit',
};
function connect(ctx: RunContext) {
  const token = secretFrom(ctx, 'token', ID, 'local app', 'pairing token');
  const base = setting(ctx, 'origin', 'http://127.0.0.1:8789');
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base) || Number(base.split(':')[2]) > 65535)
    throw Error('The local address is invalid. Open the studio from the launcher again.');
  return createClient({
    id: ID, name: NAME, ctx, base: base + '/imagine', headers: { Authorization: 'Bearer ' + token },
    secret: token, timeoutMs: 300_000, unreachable: 'Could not reach the local app. Keep its window open and check the connection.',
    explain: (status, body) => {
      const detail = textAt(body, 'error');
      if (!detail) return;
      const code = at(body, 'unconfirmed') ? 'unconfirmed' : errorCodes[status] ?? (status >= 500 ? 'unknown' : 'invalid-input');
      return { code, message: detail.replaceAll(token, '[token]').slice(0, 480) };
    },
  });
}

export async function readDraftSeconds(id: string, ctx: RunContext): Promise<number> {
  const c = connect(ctx);
  const seconds = at(await c.post('/draft', { id }), 'seconds');
  if (typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 1)
    throw c.fail('invalid-input', 'Choose a finished video draft with a known duration.');
  return seconds;
}

async function upload(c: Client, file: Blob) {
  const data = await c.read('/upload', {
    method: 'POST', body: file, headers: { 'Content-Type': file.type },
  }, r => r.json());
  const url = c.need(data, 'url');
  if (!/^https:\/\//.test(url)) throw c.fail('unknown', 'The upload has no usable address. Check your connection and try again.');
  return url;
}

async function prepare(c: Client, ctx: RunContext, fields: Record<string, unknown>) {
  const files = Object.values(fields).flat().filter((f): f is Blob => f instanceof Blob);
  if (files.some(file => !file.size || file.size > 100 * 1024 * 1024 || !/^(image|audio|video)\//.test(file.type)))
    throw c.fail('invalid-input', 'Use a nonempty image, recording or video up to 100 MB each.');
  const ready: Record<string, unknown> = {};
  let sent = 0;
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === '' || value === null) continue;
    const items = [];
    for (const item of Array.isArray(value) ? value : [value]) {
      if (!(item instanceof Blob)) { items.push(item); continue; }
      ctx.onProgress?.({ phase: 'uploading', note: 'Sending file ' + (++sent) + ' of ' + files.length });
      items.push(await upload(c, item));
    }
    ready[key] = Array.isArray(value) ? items : items[0];
  }
  return ready;
}

const valid = (id: string) => /^[\w-]{1,200}$/.test(id);
export async function runImagineModel(model: ImagineModel, input: Record<string, unknown>, ctx: RunContext, seconds?: number) {
  const c = connect(ctx);
  let id = ctx.job?.resume;
  if (id === undefined) {
    const problem = validateImagineInput(model, input, seconds);
    if (problem) throw c.fail('invalid-input', problem);
    const quote = estimateImagineModel(model, input, seconds);
    if (quote.usd == null) throw c.fail('invalid-input', quote.note || 'Check this model’s price before continuing.');
    const request = { model: model.id, type: model.type, input: await prepare(c, ctx, input), confirmed: true, rights: true };
    const result = await submit(ctx, ID, NAME, () => c.post('/submit', request));
    id = textAt(result, 'id');
    if (!id || !valid(id)) throw c.fail('unconfirmed', 'No job number came back. Check your provider history before paying again.');
    await ctx.job?.accepted(id);
  }
  if (!valid(id)) throw c.fail('unconfirmed', 'Check your provider history. This saved job number is invalid.');
  const ticket = id;
  const resume = ctx.job ? 'Resume to collect this job without starting another.' : 'Check your account before trying again.';
  ctx.onProgress?.({ phase: 'queued' });
  try {
    const count = await poll(c, {
      everyMs: model.type === 'video' ? 5000 : 3000, timeoutMs: 600_000, patienceMs: 120_000,
      timeoutMessage: 'Still waiting after 10 minutes. ' + resume, lostMessage: 'Lost the connection. ' + resume,
      onFault: () => ctx.onProgress?.({ phase: 'running', note: 'Reconnecting to the same job…' }),
      step: async () => {
        const result = await c.post('/status', { id: ticket });
        const status = textAt(result, 'status');
        if (status === 'failed') {
          await ctx.job?.over();
          throw c.fail('rejected', c.clean(textAt(result, 'error') || 'Generation failed. The charge was refunded. Review your inputs.'));
        }
        if (status === 'completed') {
          const n = at(result, 'count');
          if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0) return n;
          throw c.fail('unknown', 'The job finished without a downloadable file. ' + resume);
        }
        if (status !== 'pending' && status !== 'processing') throw c.fail('unknown', 'The job status was unclear. ' + resume);
        ctx.onProgress?.({ phase: status === 'pending' ? 'queued' : 'running' });
      },
    }).catch(async error => {
      if (isGone(error)) throw await jobGone(ctx, ID, NAME);
      throw error;
    });
    const files: Blob[] = [];
    for (let index = 0; index < count; index++) {
      ctx.onProgress?.({ phase: 'downloading', note: 'Saving file ' + (index + 1) + ' of ' + count });
      const file = await c.postForBlob('/download', { id: ticket, index }, model.type === 'video' ? 'video/mp4' : 'image/png');
      if (!file.type.startsWith(model.type + '/')) throw c.fail('unknown', 'The file format did not match the request. ' + resume);
      files.push(file);
    }
    return { id: ticket, files };
  } catch (error) {
    if (ctx.signal.aborted) throw c.fail('cancelled', 'Stopped waiting. This job may finish and incur a charge. ' + resume);
    throw error;
  }
}

// These two existing Studio tools have specific input contracts. The full catalogue is available in Model studio.
const photoId = 'imagineart-frame-1.0';
const imageId = 'imagineart-2.0';
const modelFor = (id: string) => savedImagineModels().find(model => model.id === id);
function requireModel(id: string) {
  const model = modelFor(id);
  if (!model) throw Error('This model is no longer listed. Select a replacement in Model studio.');
  return model;
}
function estimate(id: string, input: Record<string, unknown>, seconds?: number): Estimate {
  const model = modelFor(id);
  if (!model) return { usd: null, note: 'Model unavailable. Check the current rates.' };
  const price = estimateImagineModel(model, input, seconds);
  return { ...price, note: price.note + (model.live ? '' : ' Saved rates from ' + model.readAt + '.') };
}
export const imagineart: ProviderAdapter = {
  manifest: {
    ...connection.manifest, id: ID, name: NAME, stages: ['talking-photo', 'image'],
    tagline: 'Create an image or animate a portrait. Enter your key in the desktop launcher.',
    dataSent: 'The local app sends the description and any portrait and recording to ImagineArt. Uploads stay in your account until deleted. Stopping the wait does not stop a paid job.',
    docsUrl: 'https://platform.imagine.art/docs',
  },
  imageRunner: connection.imageRunner,
  check: (ctx) => checked(async () => { await connect(ctx).get('/check'); return 'Account connected. No work started.'; }),
  talkingPhoto: {
    minSeconds: 1, maxSeconds: 60, resolutions: ['480p', '720p'],
    async animate(req, ctx) {
      const prompt = req.motionPrompt?.trim();
      const input = { image_url: req.photo, audio_url: req.audio, resolution: req.resolution, ...(prompt && { prompt }) };
      const { files } = await runImagineModel(requireModel(photoId), input, ctx, req.durationSec);
      return { video: files[0]! };
    },
    estimate: ({ durationSec, resolution }) => estimate(photoId, { resolution }, durationSec),
  },
  image: {
    async create({prompt, aspect, approved}, ctx) {
      if (!approved && !ctx.job?.resume) throw Error('Review the description and confirm the charge before continuing.');
      const { files } = await runImagineModel(requireModel(imageId), { prompt: prompt.trim(), aspect_ratio: aspect }, ctx);
      return { image: files[0]! };
    },
    estimate: () => estimate(imageId, {}),
  },
};
