/**
 * Docs, read 2026-12-25: https://fal.ai/docs/api-reference/inference-api/queue/submit, https://fal.ai/models/veed/fabric-1.0/llms.txt,
 * https://fal.ai/docs/documentation/model-apis/fal-cdn. The model caps addresses at 2,083 characters, so data URIs cannot work and
 * files go through storage the way fal's own client does it (github.com/fal-ai/fal-js, libs/client/src/storage.ts).
 * The one-minute limit is from https://support.veed.io/en/articles/15230480-veed-fabric-1-0-api. No minimum is documented.
 */
import { ProviderError, type ProviderAdapter, type RunContext, type TalkingPhotoStage, type VoiceStage } from '@openheygen/contracts';
import { at, checked, createClient, HttpError, isGone, jobGone, mimeOf, poll, roundUsd, secretFrom, setting, submit, textAt, type Client } from '../http.ts';
import { speechModel, VOICES } from './fal-voices.ts';

const ID = 'fal'; const NAME = 'fal';
const ENDPOINT = 'veed/fabric-1.0';
const QUEUE = 'https://queue.fal.run';
const USD_PER_SECOND = { '480p': 0.08, '720p': 0.15 };
/** Uploads are readable by anyone with the link, so ask fal to delete them after a day. */
const EXPIRES = JSON.stringify({ expiration_duration_seconds: 86_400 });

function connect(ctx: RunContext, base = QUEUE): Client {
  const key = secretFrom(ctx, 'apiKey', ID, NAME);
  return createClient({
    id: ID, name: NAME, ctx, base, headers: { Authorization: `Key ${key}` }, secret: key,
    detail: (b) => textAt(b, 'detail.0.msg') ?? textAt(b, 'detail') ?? textAt(b, 'error.message'),
    explain: (status, b) => {
      const said = textAt(b, 'detail') ?? '';
      if (status === 403 && /balance|spend|billing|locked/i.test(said)) return { code: 'balance', message: `Your ${NAME} balance or spending limit does not cover this. Add funds or raise the limit, then try again.` };
      if (textAt(b, 'detail.0.type') === 'content_policy_violation') return { code: 'rejected', message: `${NAME} declined the photo or voice under its content rules. Use different ones.` };
      if (status === 404) return { code: 'invalid-input', message: `${NAME} does not have this model. Check the model ID in AI sources.` };
      return undefined;
    },
  });
}

function endpointOf(ctx: RunContext): string {
  const id = setting(ctx, 'endpoint', ENDPOINT).replace(/^\/+|\/+$/g, '');
  if (!/^[\w-][\w.-]*(\/[\w-][\w.-]*)+$/.test(id)) throw new ProviderError(ID, 'invalid-input', `That model ID does not work. Use one like ${ENDPOINT}.`);
  return id;
}

async function upload(ctx: RunContext, file: Blob, fallbackType: string, name: string): Promise<string> {
  const c = connect(ctx, 'https://rest.fal.ai'); const type = mimeOf(file, fallbackType);
  const made = await c.post('/storage/upload/initiate?storage_type=fal-cdn-v3', { content_type: type, file_name: `${name}.${type.split('/')[1]?.replace(/\W.*/, '') || 'bin'}` }, { 'X-Fal-Object-Lifecycle': EXPIRES });
  const fileUrl = c.need(made, 'file_url');
  if (!/^https:\/\//i.test(fileUrl) || fileUrl.length > 2083) throw c.fail('unknown', 'fal did not return a usable file address. Try again.');
  await c.putFile(c.need(made, 'upload_url'), file, type);
  return fileUrl;
}

/** Follows the links fal returns, but only on fal's own queue, because the key goes with them. */
function pathOf(c: Client, reply: unknown, field: string): string {
  const url = c.need(reply, field);
  if (!url.startsWith(`${QUEUE}/`)) throw c.fail('unknown', `${NAME} pointed to an address this app does not trust. Nothing was sent there.`);
  return url.slice(QUEUE.length);
}

interface JobPaths { status: string; result: string; cancel: string }
/** Tickets come from this browser's storage. They are paths, never addresses, so the key cannot be sent anywhere else. */
function readTicket(ticket: string): JobPaths | null {
  try {
    const paths: unknown = JSON.parse(ticket);
    if (!Array.isArray(paths) || paths.length !== 3) return null;
    const [status, result, cancel] = paths;
    if (typeof result !== 'string' || result.length > 2048 || !/^\/[\w-][\w.-]*(?:\/[\w-][\w.-]*)+\/requests\/[\w-]+$/.test(result)) return null;
    return status === result + '/status' && cancel === result + '/cancel' ? { status, result, cancel } : null;
  } catch { return null; }
}
// A cancellation request for a running job does not guarantee that it stopped.
// https://fal.ai/docs/api-reference/inference-api/queue/cancel
async function stop(ctx: RunContext, path: string) {
  const client = connect({ ...ctx, signal: AbortSignal.timeout(5000) });
  const reply = await client.read(path, { method: 'PUT', keepalive: true }, r => r.json()).catch(() => null);
  if (textAt(reply, 'status') !== 'OK') return false;
  await ctx.job?.over();
  return true;
}
const recover = (ctx: RunContext) => ctx.job ? 'Try again to collect the same job without paying twice.' : 'Check your fal account before trying again.';
/** Runs one queued job, or picks up an earlier one, and returns the model's reply. */
async function runJob(c: Client, ctx: RunContext, what: 'video' | 'voice', endpoint: string, makeBody: () => Promise<Record<string, unknown>>): Promise<unknown> {
  let job: JobPaths | null;
  if (ctx.job?.resume !== undefined) {
    job = readTicket(ctx.job.resume);
    if (!job) {
      await ctx.job.over();
      throw c.fail('unconfirmed', 'The saved fal job details are damaged. Check your fal account before sending another paid request.');
    }
  } else {
    const body = await makeBody();
    const reply = await submit(ctx, ID, NAME, () => c.post(`/${endpoint}`, body, { 'X-Fal-Object-Lifecycle-Preference': EXPIRES }));
    const ticket = JSON.stringify(['status_url','response_url','cancel_url'].map(field => pathOf(c, reply, field)));
    job = readTicket(ticket);
    if (!job) throw c.fail('unconfirmed', 'fal did not confirm the job details. Check your fal account before trying again.');
    await ctx.job?.accepted(ticket);
  }
  const { status: statusPath, result, cancel } = job;
  ctx.onProgress?.({ phase: 'queued' });
  let completed = false;
  try {
    return await poll(c, {
      everyMs: 3000, timeoutMs: 3_600_000, timeoutMessage: `Stopped waiting for fal after an hour. The job may still finish and be charged. ${recover(ctx)}`,
      patienceMs: 1_800_000,
      lostMessage: `Lost the connection to ${NAME}. The job may still finish and be charged. ${ctx.job ? 'Try again to go on waiting for the same job. You will not pay for it twice.' : `Check your ${NAME} account before you try again.`}`,
      onFault: () => ctx.onProgress?.({ phase: 'running', note: 'Connection lost. Waiting for it to come back' }),
      step: async () => {
        if (completed) return c.get(result);
        const reply = await c.get(statusPath); const status = textAt(reply, 'status');
        const requestId = textAt(reply, 'request_id');
        if (requestId && requestId !== result.split('/').at(-1)) throw c.fail('unknown', 'fal reported a different job. Check the result in your account.');
        // A failed or cancelled job also reports COMPLETED. Only "error" tells them apart.
        const error = textAt(reply, 'error') ?? textAt(reply, 'error_type');
        if (error) {
          await ctx.job?.over();
          throw c.fail('unknown', `${NAME} could not make this ${what}. ${what === 'video' ? 'Check that the photo shows one clear face, then try again.' : 'Try again, or use another voice.'} ${NAME} said: ${c.clean(error)}`);
        }
        if (status === 'COMPLETED') {
          completed = true;
          return c.get(result);
        }
        if (status !== 'IN_PROGRESS' && status !== 'IN_QUEUE') throw c.fail('unknown', `fal did not report progress. ${recover(ctx)}`);
        ctx.onProgress?.({ phase: status === 'IN_PROGRESS' ? 'running' : 'queued' });
        return undefined;
      },
    });
  } catch (e) {
    if (ctx.signal.aborted) {
      if (!completed && await stop(ctx,cancel)) throw c.fail('cancelled', 'fal removed the job from its queue.');
      throw c.fail('cancelled', `Stopped waiting. fal may still charge for this ${what}. ${recover(ctx)}`);
    }
    if (isGone(e)) throw await jobGone(ctx, ID, NAME);
    // The model refused the photo, voice or text. Nothing is left to collect.
    if (e instanceof HttpError && e.status === 422) await ctx.job?.over();
    throw e;
  }
}

async function download(c: Client, ctx: RunContext, reply: unknown, kind: 'audio' | 'video') {
  ctx.onProgress?.({ phase: 'downloading' });
  try {
    return await c.download(c.need(reply, kind + '.url'), kind === 'audio' ? 'audio/mpeg' : 'video/mp4');
  } catch (error) {
    if (ctx.signal.aborted) throw c.fail('cancelled', `Stopped downloading. fal finished the ${kind} and may charge for it. ${recover(ctx)}`);
    if (error instanceof HttpError && [401,403,404,410].includes(error.status))
      throw c.fail('unknown', 'The download link may have expired. Check the finished result in your fal account before paying for another.');
    throw error;
  }
}

const isFabric = (endpoint: string) => endpoint === ENDPOINT || endpoint.startsWith(`${ENDPOINT}/`);
const talkingPhoto: TalkingPhotoStage = {
  minSeconds: 0, maxSeconds: 60, resolutions: ['480p', '720p'],
  // The default model has no text input. Others are assumed to take one.
  usesMotion: (credentials) => !isFabric(credentials.endpoint?.trim().replace(/^\/+|\/+$/g, '') || ENDPOINT),
  async animate(req, ctx) {
    const c = connect(ctx); const endpoint = endpointOf(ctx); const fabric = isFabric(endpoint);
    const prompt = req.motionPrompt?.trim();
    if (!Number.isFinite(req.durationSec) || req.durationSec <= 0) throw c.fail('invalid-input', 'Choose a recording with a known duration.');
    if (fabric && !talkingPhoto.resolutions.includes(req.resolution)) throw c.fail('invalid-input', 'Choose 480p or 720p.');
    if (fabric && req.durationSec > 60) throw c.fail('invalid-input', 'This model makes up to 60 seconds at a time. Shorten the scene.');
    const reply = await runJob(c, ctx, 'video', endpoint, async () => {
      if (!req.photo.size || !req.audio.size) throw c.fail('invalid-input', 'The photo or voice file is empty. Choose another one.');
      if (!mimeOf(req.photo,'image/jpeg').startsWith('image/') || !mimeOf(req.audio,'audio/mpeg').startsWith('audio/'))
        throw c.fail('invalid-input', 'Choose one photo and a speech recording before sending them to fal.');
      ctx.onProgress?.({ phase: 'uploading' });
      const image_url = await upload(ctx, req.photo, 'image/jpeg', 'photo');
      const audio_url = await upload(ctx, req.audio, 'audio/mpeg', 'voice');
      return { image_url, audio_url, ...(fabric ? { resolution: req.resolution } : prompt ? { prompt } : {}) };
    });
    return { video: await download(c,ctx,reply,'video') };
  },
  estimate: ({ durationSec, resolution }) => ({
    usd: roundUsd(durationSec * USD_PER_SECOND[resolution]),
    note: `Approximate: $${USD_PER_SECOND[resolution]} per second at ${resolution} with the default model. Another model has its own price.`,
  }),
};

const MAX_CHARS = 2500;
const voice: VoiceStage = {
  // Both models accept this range of speeds.
  maxChars: MAX_CHARS, speed: { min: 0.7, max: 1.2 },
  // The list is part of the app, so looking at voices sends nothing.
  listVoices: async () => VOICES,
  async speak({ text, voiceId, speed }, ctx) {
    const c = connect(ctx); const chosen = speechModel(voiceId);
    if (!chosen) throw c.fail('invalid-input', `${NAME} does not offer this voice here. Choose another one.`);
    if (!text.trim()) throw c.fail('invalid-input', 'Write a script first.');
    if (text.length > MAX_CHARS) throw c.fail('invalid-input', `Shorten the script to ${MAX_CHARS} characters. It has ${text.length}.`);
    if (!Number.isFinite(speed) || speed < 0.7 || speed > 1.2) throw c.fail('invalid-input', `${NAME} speaks at 0.7 to 1.2 times normal speed. Change the speed.`);
    const reply = await runJob(c, ctx, 'voice', chosen.model.endpoint, async () => chosen.model.body(text, chosen.voice, speed));
    return { audio: await download(c,ctx,reply,'audio') };
  },
  estimate({ text, voiceId }) {
    const price = speechModel(voiceId)?.model.usdPer1000;
    return price === undefined ? { usd: null, note: 'Choose a voice to see the cost.' } : { usd: roundUsd(text.length * price / 1000), note: `Approximate: $${price} per 1,000 characters for this voice. Prices can change.` };
  },
};

export const fal: ProviderAdapter = {
  manifest: {
    id: ID, name: NAME, location: 'remote', stages: ['voice', 'talking-photo'], worksInBrowser: true,
    tagline: 'Speaks, and makes a photo talk, with one key.',
    credentials: [
      { key: 'apiKey', label: 'API key', secret: true, required: true, help: 'Use a separate key with a spending limit. fal advises keeping keys out of browsers, so do not save it on a shared computer.' },
      { key: 'endpoint', label: 'Animation model ID', secret: false, required: false, defaultValue: ENDPOINT, placeholder: ENDPOINT, help: 'Another model must take image_url and audio_url and return video. The resolution choice, 60 second limit and price shown are for the default model.' },
    ],
    dataSent: 'fal and the selected model provider receive your script for speech, or your photo and voice recording for animation. A custom animation model can also receive movement directions. Only send media you have permission to use. Anyone with a file link can open it. This app requests deletion after one day.',
    keyUrl: 'https://fal.ai/dashboard/keys', docsUrl: 'https://fal.ai/models/veed/fabric-1.0/api',
  },
  // Pricing needs a valid key and starts no work: https://fal.ai/docs/platform-apis/v1/models/pricing
  check: (ctx) => checked(async () => {
    const endpoint = endpointOf(ctx);
    const client = connect(ctx, 'https://api.fal.ai/v1');
    const reply = await client.get(`/models/pricing?endpoint_id=${encodeURIComponent(endpoint)}`);
    const price = at(reply,'prices.0.unit_price'), unit = textAt(reply,'prices.0.unit');
    if (textAt(reply,'prices.0.endpoint_id') !== endpoint || textAt(reply,'prices.0.currency') !== 'USD' ||
        typeof price !== 'number' || !Number.isFinite(price) || price < 0 || !unit || !/^[\w .-]{1,48}$/.test(unit))
      return 'The key works. fal did not confirm a price for this model. Check availability and pricing before generating.';
    return `The key works. fal lists a base rate of $${price} per ${client.clean(unit)}. Resolution and duration may change the cost. This does not check your balance.`;
  }),
  voice, talkingPhoto,
};
