import type { ImageModel, ImageRunnerStatus, ProviderAdapter, RunContext } from '@openheygen/contracts';
import { at, checked, createClient, secretFrom, setting, textAt } from '../http.ts';

const BASE = 'http://127.0.0.1:8789';
const SIZES = { '16:9': [1024, 576], '9:16': [576, 1024], '1:1': [768, 768] };
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

function validModel(value: unknown): value is ImageModel {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<ImageModel>;
  return typeof r.id === 'string' && !!r.id && typeof r.name === 'string' && !!r.name
    && typeof r.gb === 'number' && Number.isFinite(r.gb) && r.gb > 0
    && typeof r.license === 'string' && typeof r.url === 'string' && r.url.startsWith('https://')
    && typeof r.installed === 'boolean';
}

function validStatus(value: unknown): value is ImageRunnerStatus {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<ImageRunnerStatus>; const r = s.recommendation;
  return typeof s.gpu === 'string' && Number.isFinite(s.memoryGB) && Number.isFinite(s.vramGB)
    && (s.diskGB === null || Number.isFinite(s.diskGB)) && typeof s.comfy === 'boolean'
    && (s.desktop === undefined || ['start','install','opening','manual','restart'].includes(s.desktop))
    && strings(s.models) && strings(s.providers) && typeof s.reason === 'string'
    && typeof s.installing === 'boolean' && Number.isFinite(s.progress) && (s.error === undefined || typeof s.error === 'string')
    && (r === null || validModel(r))
    && (s.manualOptions === undefined || (Array.isArray(s.manualOptions) && s.manualOptions.every(validModel)));
}

function adapter(provider: string, title: string, keyVariable?: string, keyUrl?: string): ProviderAdapter {
  const id = 'image-runner-' + provider; const name = title + (keyVariable ? ' via image runner' : '');
  function connect(ctx: RunContext, timeoutMs = 15_000) {
    const secret = secretFrom(ctx, 'token', id, 'image runner', 'pairing token');
    const origin = setting(ctx, 'origin', BASE);
    if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) || Number(origin.split(':')[2]) > 65535)
      throw Error('The local connection is invalid. Reopen the studio from the launcher.');
    return createClient({
      id, name: 'Image runner', base: origin, ctx, secret, timeoutMs,
      headers: { Authorization: 'Bearer ' + secret },
      detail: (body) => textAt(body, 'error'),
      explain: status => status===401 ? {code:'auth',message:'The local app rejected this pairing token. Copy the current one from the open runner and connect again.'}
        : status===403 ? {code:'auth',message:'This site cannot connect to the local app. Use the official web studio or open the studio on your computer.'} : undefined,
      unreachable: 'Could not reach the local app. Reopen it and allow this browser to connect to your computer.',
    });
  }
  return {
    manifest: {
      id, name, location: keyVariable ? 'remote' : 'local', stages: ['image'], worksInBrowser: true, keyUrl,
      tagline: keyVariable ? 'Uses ' + keyVariable + ' on your computer.' : 'Use an installed checkpoint or find one that fits your computer.',
      credentials: [
        { key: 'token', label: 'Pairing token', secret: true, required: true, help: 'Shown when you start the image runner.' },
        { key: 'model', label: 'Checkpoint', secret: false, required: !keyVariable, help: 'Select an installed checkpoint.' },
        { key: 'enabled', label: 'Configured sources', secret: false, required: true, help: 'Check the image runner connection first.' },
      ],
      dataSent: keyVariable ? 'The image runner sends your prompt to ' + title + ' using the API key in its environment. This provider returns its default image size. The background is fitted to your video.' : 'Your description goes to your local ComfyUI installation.',
    },
    check: (ctx) => checked(async () => { await connect(ctx).get('/status'); return 'Image runner connected.'; }),
    imageRunner: {
      provider, keyVariable,
      async status(ctx) {
        const c = connect(ctx); const result = await c.get('/status');
        if (!validStatus(result)) throw c.fail('unknown', 'The image runner returned an invalid status. Check its version.');
        return { ...result, error: result.error ? c.clean(result.error) : undefined };
      },
      ...(!keyVariable && { async startDesktop(ctx: RunContext) {
        const c = connect(ctx);
        const result = await c.post('/start-comfy', {});
        if (textAt(result, 'desktop') !== 'opening') throw c.fail('unknown', 'Open ComfyUI and check again.');
      } }),
      async install(modelId, acceptLicense, ctx) {
        const c = connect(ctx);
        const open = modelId === 'z-image';
        if (keyVariable || !modelId || (!open && !acceptLicense)) throw c.fail('invalid-input', 'Review and accept the checkpoint license before downloading.');
        const restricted = modelId === 'sdxl' || modelId === 'sd15';
        await c.post('/install', open ? { id: modelId } : { id: modelId, acceptLicense, ...(restricted && {manual:true}) });
      },
    },
    image: {
      estimate: () => keyVariable ? { usd: null, note: 'Check the price in your provider account before generating.' } : { usd: 0, note: 'Runs on your own hardware.' },
      ...(!keyVariable && { edit: async (request: { prompt: string; aspect: keyof typeof SIZES; image: string; strength: number }, ctx: RunContext) => {
        const { prompt, aspect, image, strength } = request;
        const [width, height] = SIZES[aspect];
        const c = connect(ctx, 20 * 60_000);
        const model = setting(ctx, 'model');
        if (!model || !prompt.trim()) throw c.fail('invalid-input', 'Choose an installed checkpoint and describe the edit.');
        const result = await c.post('/generate', { provider, model, prompt, image, strength, width, height });
        const data = c.need(result, 'image');
        if (!/^data:image\/(png|jpeg|webp);base64,/.test(data)) throw c.fail('unknown', 'The runner returned an unsupported picture.');
        const bytes = Uint8Array.from(atob(data.split(',')[1]!), s => s.charCodeAt(0));
        return { image: new Blob([bytes], { type: data.slice(5,data.indexOf(';')) }) };
      } }),
      async create({ prompt, aspect, quality, approved, confirmNewCharge }, ctx) {
        const c = connect(ctx, 20 * 60_000); const model = setting(ctx, 'model');
        if (!prompt.trim() || prompt.length > 2000) throw c.fail('invalid-input', 'Describe the image in 1 to 2,000 characters.');
        if (quality && (keyVariable || model !== 'Z-Image Turbo' || quality !== 'full')) {
          throw c.fail('invalid-input', 'Choose the recommended local model to use full resolution.');
        }
        if (!keyVariable && !model) throw c.fail('invalid-input', 'Select a local checkpoint in AI Sources.');
        if (keyVariable && approved!==true) throw c.fail('invalid-input','Confirm permission to send the description and pay the provider before continuing.');
        const [width, height] = SIZES[aspect];
        ctx.onProgress?.({ phase: 'running', note: 'Creating the image with ' + title + '…' });
        let result: unknown;
        try {
          const request = { provider, prompt: prompt.trim(), width, height, ...(quality && { quality }),
            ...(keyVariable ? { confirmed: true, rights: true } : { model }) };
          result = await c.post('/generate', request);
          if (keyVariable && at(result, 'unconfirmed') === true) {
            ctx.signal.throwIfAborted();
            if (!confirmNewCharge?.()) throw c.fail('unconfirmed', 'Check your provider history before requesting a new image. You may have already been charged.');
            result = await c.post('/generate', { ...request, startOver: true });
          }
        } catch (error) {
          if (ctx.signal.aborted && keyVariable) throw c.fail('cancelled', 'You stopped waiting. The provider may still finish and charge your account.');
          if (keyVariable && error instanceof Error && 'code' in error && ['timeout','network'].includes(String(error.code)))
            throw c.fail('unconfirmed', 'The connection broke. Check your '+title+' account before retrying. You may already have been charged.');
          throw error;
        }
        const failure = textAt(result, 'error');
        if (failure) throw c.fail('unknown', c.clean(failure));
        const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(c.need(result, 'image'));
        if (match) {
          try {
            const bytes = Uint8Array.from(atob(match[2]!), (s) => s.charCodeAt(0));
            return { image: new Blob([bytes], { type: match[1] }) };
          } catch { /* invalid encoded image */ }
        }
        throw c.fail('unknown', 'The runner did not return a supported image.');
      },
    },
  };
}

export const imageRunners = [
  adapter('comfyui', 'ComfyUI'),
  adapter('imagineart', 'ImagineArt', 'IMAGINEART_API_KEY', 'https://platform.imagine.art/'),
  adapter('fal', 'fal', 'FAL_KEY', 'https://fal.ai/dashboard/keys'),
  adapter('replicate', 'Replicate', 'REPLICATE_API_TOKEN', 'https://replicate.com/account/api-tokens'),
];
