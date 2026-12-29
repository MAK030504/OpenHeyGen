import { poll } from '../transport.mjs';

export default {
  id: 'replicate', contract: 'hosted-image/1', version: '1.1.0',
  async generate(prompt, api, pause, context = {}) {
    const ticket = context.resume ?? (await api('/v1/models/black-forest-labs/flux-schnell/predictions', { input: { prompt } }))?.id;
    const job = await poll('replicate', ticket, pause, id => api('/v1/predictions/' + id), context);
    const first = Array.isArray(job.output) ? job.output[0] : job.output;
    return first?.url || first;
  }
};
