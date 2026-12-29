import { poll } from '../transport.mjs';

export default {
  id: 'imagineart', contract: 'hosted-image/1', version: '1.1.0',
  async generate(prompt, api, pause, context = {}) {
    const { width, height } = context;
    const aspect = width && height && ['1:1', '16:9', '9:16'].find(value => {
      const [w, h] = value.split(':').map(Number);
      return width * h === height * w;
    });
    const input = { prompt, ...(aspect && { aspect_ratio: aspect }) };
    const ticket = context.resume ?? (await api('/v1/image/generate', { model: 'imagineart-2.0', input }))?.data?.id;
    const job = await poll('imagineart', ticket, pause,
      async id => (await api('/v1/generations/' + id + '/status')).data, context);
    const first = Array.isArray(job.images) ? job.images[0] : job.images;
    return first?.url || first;
  }
};
