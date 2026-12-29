import { poll } from '../transport.mjs';

// The fal JS client's queue routes use the application ID for reads, omitting
// the subpath used on submission. Keep the runner's single-send transport.
const result = id => '/fal-ai/flux/requests/' + id;

export default {
  id: 'fal', contract: 'hosted-image/1', version: '1.1.0',
  async generate(prompt, api, pause, job = {}) {
    let id = job.resume;
    if (!id) {
      const response = await api('/fal-ai/flux/schnell', { prompt });
      if (response?.images?.[0]?.url) return response.images[0].url;
      id = response?.request_id;
    }
    await poll('fal', id, pause, ticket => api(result(ticket) + '/status'), job);
    return (await api(result(id))).images?.[0]?.url;
  }
};
