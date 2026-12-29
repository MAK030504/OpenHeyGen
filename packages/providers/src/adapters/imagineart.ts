/**
 * Docs, read 2026-12-25: https://docs.imagine.art/api/endpoint-reference, /api/model-reference, /api/uploads, /api/errors.
 * Resolutions and prices are from the public GET /models and GET /cost, which list 480p at half the 720p price.
 */
import type { ImageStage, ProviderAdapter, RunContext, TalkingPhotoRequest, TalkingPhotoStage } from '@openheygen/contracts';
import { HttpError, checked, createClient, isGone, jobGone, mimeOf, poll, roundUsd, secretFrom, submit, textAt, type Client } from '../http.ts';

const ID = 'imagineart'; const NAME = 'ImagineArt';
const MAX_UPLOAD = 100 * 1024 * 1024;
const USD_PER_SECOND = { '480p': 0.018, '720p': 0.036 };
const USD_PER_IMAGE = 0.045;

function connect(ctx: RunContext): Client {
  const key = secretFrom(ctx, 'apiKey', ID, NAME);
  return createClient({
    id: ID, name: NAME, ctx, base: 'https://api.imagine.art/v1', headers: { Authorization: `Bearer ${key}` }, secret: key,
    detail: (b) => textAt(b, 'message') ?? textAt(b, 'error'),
    explain: (status) => status === 403 ? { code: 'auth', message: `${NAME} blocked this key. Check the key's website, address and model limits at platform.imagine.art.` } : undefined,
  });
}

const validId = (value: string) => /^[\w-]{1,200}$/.test(value);
function fileType(c: Client, file: Blob, fallbackType: string, what: string) {
  if (!file.size) throw c.fail('invalid-input', `The ${what} file is empty. Choose another one.`);
  if (file.size > MAX_UPLOAD) throw c.fail('invalid-input', `The ${what} is over 100 MB. Use a smaller file.`);
  const type = mimeOf(file, fallbackType);
  if (type.split('/')[0] !== fallbackType.split('/')[0]) throw c.fail('invalid-input', `Choose a different file for the ${what}. Check its format first.`);
  return type;
}

async function upload(c: Client, file: Blob, type: string, what: string): Promise<string> {
  const made = await c.post('/assets/files/uploads', { content_type: type, content_length: file.size });
  const id = c.need(made, 'data.id');
  if (!validId(id)) throw c.fail('unknown', 'ImagineArt did not return a usable upload address. Try again.');
  await c.putFile(c.need(made, 'data.upload_url'), file, type);
  await poll(c, {
    everyMs: 2000, timeoutMs: 120_000, timeoutMessage: `${NAME} is taking too long to prepare the ${what}. Try again.`,
    // Documented: 500 here means the file is still being prepared.
    tolerate: (e, elapsed) => e instanceof HttpError && e.status === 500 ? elapsed < 60_000 : undefined,
    step: async () => {
      const status = textAt(await c.get(`/assets/files/${encodeURIComponent(id)}/status`), 'data.status');
      if (status === 'error') throw c.fail('invalid-input', `${NAME} could not open the ${what}. Try a different file.`);
      return status === 'finished' ? true : undefined;
    },
  });
  return `https://asset.imagine.art/processed/${encodeURIComponent(id)}`;
}

const LATER = 'Try again to go on waiting for the same job. You will not pay for it twice.';
/** Starts a job, or picks up an earlier one, and waits for the address of its first result. */
async function generate(c: Client, ctx: RunContext, kind: 'image' | 'video', makeBody: () => Promise<{ model: string; input: Record<string, string> }>): Promise<string> {
  let id = ctx.job?.resume ?? '';
  if (ctx.job?.resume !== undefined) {
    if (!validId(id)) {
      await ctx.job.over();
      throw c.fail('unconfirmed', 'The saved ImagineArt job details are damaged. Check your account before sending another paid request.');
    }
  } else {
    const body = await makeBody();
    id = c.need(await submit(ctx, ID, NAME, () => c.post(`/${kind}/generate`, body)), 'data.id');
    if (!validId(id)) throw c.fail('unconfirmed', 'ImagineArt did not confirm the job details. Check your account before trying again.');
    await ctx.job?.accepted(id);
  }
  ctx.onProgress?.({ phase: 'queued' });
  try {
    return await poll(c, {
      everyMs: kind === 'image' ? 3000 : 5000, timeoutMs: 600_000,
      patienceMs: 1_800_000,
      lostMessage: `Lost the connection to ${NAME}. The job may still finish and be charged. ${ctx.job ? LATER : `Check your ${NAME} account before you try again.`}`,
      timeoutMessage: `${NAME} has not finished after 10 minutes. It may still finish and be charged. ${ctx.job ? LATER : `Check your ${NAME} account before you try again.`}`,
      onFault: () => ctx.onProgress?.({ phase: 'running', note: 'Connection lost. Waiting for it to come back' }),
      step: async () => {
        const reply = await c.get(`/generations/${encodeURIComponent(id)}/status`);
        const status = textAt(reply, 'data.status');
        const returnedId = textAt(reply, 'data.id');
        if (returnedId && returnedId !== id) throw c.fail('unknown', 'ImagineArt returned a different job. Check the result in your account.');
        if (status === 'completed') return c.need(reply, `data.${kind}s.0.url`);
        if (status === 'failed') {
          await ctx.job?.over();
          const said = textAt(reply, 'data.error') ?? textAt(reply, 'data.message');
          throw c.fail('unknown', `${NAME} could not make this ${kind}, and refunded it.${kind === 'video' ? ' Use a clear, front-facing photo with one face and clean speech.' : ' Change the description, then try again.'}${said ? ` ${NAME} said: ${c.clean(said)}` : ''}`);
        }
        if (status !== 'processing' && status !== 'pending')
          throw c.fail('unknown', `ImagineArt did not report progress. ${ctx.job ? LATER : 'Check your account before trying again.'}`);
        ctx.onProgress?.({ phase: status === 'processing' ? 'running' : 'queued' });
        return undefined;
      },
    });
  } catch (e) {
    // The API has no way to stop a job, so do not let the user think it cost nothing.
    if (ctx.signal.aborted) throw c.fail('cancelled', `Stopped waiting. ${NAME} had already started, so it may still charge you. ${ctx.job ? LATER : 'Check your account before trying again.'}`);
    if (isGone(e)) throw await jobGone(ctx, ID, NAME);
    throw e;
  }
}

async function download(c: Client, ctx: RunContext, url: string, type: string) {
  ctx.onProgress?.({ phase: 'downloading' });
  try {
    return await c.download(url, type);
  } catch (error) {
    if (ctx.signal.aborted) throw c.fail('cancelled', `Stopped downloading. ImagineArt completed the job and may charge for it. ${ctx.job ? 'Try again to download the same result.' : 'Find the result in your ImagineArt account.'}`);
    if (error instanceof HttpError && [401,403,404,410].includes(error.status))
      throw c.fail('unknown', 'The download link may have expired. Check the finished result in your ImagineArt account before paying for another.');
    throw error;
  }
}

const talkingPhoto: TalkingPhotoStage = {
  minSeconds: 1, maxSeconds: 60, resolutions: ['480p', '720p'],
  async animate(req: TalkingPhotoRequest, ctx: RunContext) {
    const c = connect(ctx);
    const prompt = req.motionPrompt?.trim() ?? '';
    if (!(req.durationSec >= 1 && req.durationSec <= 60)) throw c.fail('invalid-input', `${NAME} needs 1 to 60 seconds of speech at a time. Change the length of this scene.`);
    if (prompt.length > 500) throw c.fail('invalid-input', `Shorten the motion description to 500 characters. It has ${prompt.length}.`);
    const url = await generate(c, ctx, 'video', async () => {
      if (!talkingPhoto.resolutions.includes(req.resolution)) throw c.fail('invalid-input', 'Choose 480p or 720p.');
      // Validate both inputs before sending either private file.
      const photoType = fileType(c,req.photo,'image/jpeg','photo');
      const audioType = fileType(c,req.audio,'audio/mpeg','voice');
      ctx.onProgress?.({ phase: 'uploading' });
      const image_url = await upload(c, req.photo, photoType, 'photo');
      const audio_url = await upload(c, req.audio, audioType, 'voice');
      return { model: 'imagineart-frame-1.0', input: { image_url, audio_url, resolution: req.resolution, ...(prompt && { prompt }) } };
    });
    return { video: await download(c,ctx,url,'video/mp4') };
  },
  estimate: ({ durationSec, resolution }) => ({
    usd: roundUsd(Math.ceil(durationSec) * USD_PER_SECOND[resolution]),
    note: `Approximate: $${USD_PER_SECOND[resolution]} per second at ${resolution}, rounded up to a full second. Prices can change.`,
  }),
};

const image: ImageStage = {
  async create({ prompt, aspect }, ctx) {
    const c = connect(ctx);
    const text = prompt.trim();
    if (!text || text.length > 2000) throw c.fail('invalid-input', 'Describe the image in 1 to 2,000 characters.');
    if (!['16:9','9:16','1:1'].includes(aspect)) throw c.fail('invalid-input', 'Choose a landscape, portrait or square image.');
    const url = await generate(c, ctx, 'image', async () => ({ model: 'imagineart-2.0', input: { prompt: text, aspect_ratio: aspect } }));
    return { image: await download(c,ctx,url,'image/png') };
  },
  estimate: () => ({ usd: USD_PER_IMAGE, note: `Approximate: $${USD_PER_IMAGE} per image. Prices can change.` }),
};

export const imagineart: ProviderAdapter = {
  manifest: {
    id: ID, name: NAME, location: 'remote', stages: ['talking-photo', 'image'], worksInBrowser: true,
    tagline: 'Makes a photo talk, and creates images. It does not make voices.',
    credentials: [{ key: 'apiKey', label: 'API key', secret: true, required: true, help: 'Set a spending limit when you create the key. Anyone who gets the key can spend up to that limit.' }],
    dataSent: 'ImagineArt receives your photo, voice recording and movement directions for video, or your description for an image. Only send media you have permission to use. Uploads stay in your account until you delete them. Stopping the wait does not cancel a paid request.',
    keyUrl: 'https://platform.imagine.art', docsUrl: 'https://docs.imagine.art/api/introduction',
  },
  // GET /models answers without a key, so it would not prove anything.
  check: (ctx) => checked(async () => { await connect(ctx).get('/generations?limit=1'); return 'The key works. This does not check your balance.'; }),
  talkingPhoto, image,
};
