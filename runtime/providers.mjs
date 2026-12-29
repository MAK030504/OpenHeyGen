import { createHash } from 'node:crypto';
import { modules } from './modules.mjs';
import { authenticatedApi, comfyOrigin, readImage } from './transport.mjs';
export { graph } from './adapters/comfyui.mjs';

// The runner owns credential selection and the allowed API origin for each key.
const hosted = {
  imagineart: { name: 'ImagineArt', key: 'IMAGINEART_API_KEY', origin: 'https://api.imagine.art', scheme: 'Bearer' },
  fal: { name: 'fal', key: 'FAL_KEY', origin: 'https://queue.fal.run', scheme: 'Key' },
  replicate: { name: 'Replicate', key: 'REPLICATE_API_TOKEN', origin: 'https://api.replicate.com', scheme: 'Bearer' }
};
export const keys = Object.freeze(Object.fromEntries(Object.entries(hosted).map(([id, value]) => [id, value.key])));

function declined(name, status) {
  if ([401, 403].includes(status)) return name + ' declined this key. Check its permissions and reconnect.';
  if (status === 402) return 'Check your balance and spending limit in ' + name + '.';
  if (status === 429) return name + ' is busy. Wait a minute before trying again.';
  return name + ' declined this image request. Check the description and model in your account.';
}

function unconfirmed(name) {
  return Object.assign(Error('Check your ' + name + ' history before paying for another image. The earlier request may have been charged.'), { unconfirmed: true });
}

export function createProviders(selected, env = process.env) {
  // Session only. Keep a provider ticket and a digest, never a description,
  // a signed output URL, image bytes or a client-supplied job ID.
  const pending = new Map();
  async function generate(input, pause = 1500, { signal, scope, onDelivered } = {}) {
    const { provider, prompt } = input;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) throw Error('Enter a prompt of 1–2000 characters.');
    if (provider === 'comfyui') return readImage(await selected.comfyui.generate(input, pause), comfyOrigin);
    if (typeof provider !== 'string' || !Object.hasOwn(hosted, provider) || !env[keys[provider]]) throw Error('Provider key is missing.');
    if (input.image || input.mask !== undefined) throw Error('Reference images require ComfyUI.');
    const { name, origin, scheme, key } = hosted[provider];
    const text = prompt.trim();
    const { width, height } = input;
    if ([width, height].some(side => side !== undefined && (!Number.isSafeInteger(side) || side <= 0)))
      throw Error('Choose a valid image size.');
    const reference = createHash('sha256').update(JSON.stringify([
      scope, provider, env[key], text, width, height
    ])).digest('hex');
    const previous = pending.get(reference);
    if (previous && !previous.ticket && input.startOver !== true) throw unconfirmed(name);
    const job = { ticket: previous?.ticket };
    const context = {
      signal, width, height, resume: job.ticket,
      submitting() { pending.set(reference, job); },
      accepted(ticket) {
        job.ticket = ticket;
        pending.set(reference, job);
      }
    };
    const forget = () => {
      if (pending.get(reference) === job) pending.delete(reference);
    };
    const api = authenticatedApi(origin, scheme + ' ' + env[key], context);
    try {
      const url = await selected[provider].generate(text, api, pause, context);
      const image = await readImage(url, undefined, signal);
      // A disconnect while the response is being written must also be recoverable.
      if (onDelivered) onDelivered(forget);
      else forget();
      return image;
    } catch (error) {
      if (pending.get(reference) !== job) throw error;
      if (error.terminal) {
        forget();
        throw Error(name + ' could not finish the image. Check your account before starting a new job.');
      }
      if (!job.ticket && [400, 401, 402, 403, 404, 405, 413, 415, 422, 429].includes(error.status)) {
        forget();
        throw Error(declined(name, error.status));
      }
      if (!job.ticket || [404, 410].includes(error.status)) {
        job.ticket = undefined;
        throw unconfirmed(name);
      }
      throw Error('Could not retrieve the image from ' + name + '. Keep the runner open and retry with the same description and shape to check this job again.');
    }
  }
  return {
    generate,
    inventory: () => selected.comfyui.inventory(),
    configured: () => Object.keys(hosted).filter(id => env[keys[id]])
  };
}

export const { generate, inventory } = createProviders(modules);
