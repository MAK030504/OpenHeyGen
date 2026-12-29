import { expect, it } from 'vitest';
import { imagineart } from '../src/adapters/imagineart.ts';
import { advance, blob, bytes, context, failure, json, server, settle, useFastClock } from './helpers.ts';

/** Paid work runs in the paired launcher, which holds the API key. The page only ever knows the pairing token. */
useFastClock();
const APP = 'http://127.0.0.1:8789/imagine'; const TOKEN = 'SECRET-pair';
const request = { photo: blob('image/png'), audio: blob('audio/mpeg', 20), durationSec: 4.2, resolution: '720p' as const };
const job = (status: string, extra = {}) => json({ status, ...extra });
const routes = () => ({
  [`POST ${APP}/upload`]: (c: { headers: Headers }) => json({ url: 'https://asset.example-cdn.com/' + (c.headers.get('content-type')!.startsWith('image/') ? 'img-1' : 'aud-1') }),
  [`POST ${APP}/submit`]: json({ id: 'gen-1' }, 202),
  [`POST ${APP}/status`]: (_: unknown, n: number) => [job('pending'), job('processing')][n - 1] ?? job('completed', { count: 1 }),
  [`POST ${APP}/download`]: bytes('video/mp4', 99),
});
const animate = (over: Record<string, unknown> = {}, req = {}) => {
  const s = server({ ...routes(), ...over } as Parameters<typeof server>[0]); const c = context(s.fetch, { token: ` ${TOKEN} ` });
  return { ...s, ...c, run: imagineart.talkingPhoto!.animate({ ...request, ...req }, c.ctx) };
};

it('uploads, generates, polls and downloads', async () => {
  const t = animate({}, { motionPrompt: ' nods ' });
  const { video } = await settle(t.run);
  expect(video.size).toBe(99); expect(video.type).toBe('video/mp4');
  expect(t.to(`POST ${APP}/upload`).map((c) => [c.headers.get('content-type'), (c.body as Blob).size])).toEqual([['image/png', 8], ['audio/mpeg', 20]]);
  expect(t.to(`POST ${APP}/submit`).map((c) => c.body)).toEqual([{ model: 'imagineart-frame-1.0', type: 'video', confirmed: true, rights: true, input: {
    image_url: 'https://asset.example-cdn.com/img-1', audio_url: 'https://asset.example-cdn.com/aud-1', resolution: '720p', prompt: 'nods' } }]);
  expect(t.to(`POST ${APP}/download`).map((c) => c.body)).toEqual([{ id: 'gen-1', index: 0 }]);
  expect(t.progress.map((p) => p.phase)).toEqual(['uploading', 'uploading', 'queued', 'queued', 'running', 'downloading']);
});
it('talks to the app on this computer only, and keeps the pairing token out of addresses and bodies', async () => {
  const t = animate(); await settle(t.run);
  for (const c of t.calls) {
    expect(c.url.startsWith(APP + '/')).toBe(true); expect(c.url).not.toContain(TOKEN); expect(JSON.stringify(c.body) ?? '').not.toContain(TOKEN);
    expect(c.headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
  }
  expect(imagineart.manifest.credentials.map((c) => c.key)).not.toContain('apiKey');
});
it('refuses an address that is not the app on this computer', async () => {
  for (const origin of ['https://evil.test', 'http://127.0.0.1.evil.test:80', 'http://192.168.1.5:8789', 'http://127.0.0.1:99999']) {
    const s = server({}); await expect(settle(imagineart.talkingPhoto!.animate(request, context(s.fetch, { token: TOKEN, origin }).ctx))).rejects.toThrow(/local address is invalid/);
    expect(s.calls).toEqual([]);
  }
});
it('leaves out an empty motion description', async () => {
  const t = animate({}, { motionPrompt: '  ' }); await settle(t.run);
  expect(t.to(`POST ${APP}/submit`)[0]!.body).not.toHaveProperty('input.prompt');
});
it('checks length and description before uploading', async () => {
  for (const req of [{ durationSec: 61 }, { durationSec: 0.4 }, { durationSec: NaN }, { motionPrompt: 'x'.repeat(501) }]) {
    const t = animate({}, req);
    expect((await failure(t.run)).code).toBe('invalid-input'); expect(t.calls).toEqual([]);
  }
});
it.each([
  [401, 'auth'], [402, 'balance'], [403, 'auth'], [422, 'rejected'], [429, 'rate-limit'], [400, 'invalid-input'], [500, 'unknown'],
] as const)('maps HTTP %i to %s and does not resubmit', async (status, code) => {
  const t = animate({ [`POST ${APP}/submit`]: json({ error: `Reason ${TOKEN}` }, status, { 'Retry-After': '7' }) });
  const e = await failure(t.run);
  expect(e.code).toBe(code); expect(e.message).toMatch(status === 500 ? /interrupted/ : /Reason/); expect(e.message).not.toContain(TOKEN);
  expect(e.retryAfterSec).toBe(status === 429 ? 7 : undefined);
  expect(t.to(`POST ${APP}/submit`)).toHaveLength(1);
});
it('explains a failed job and the refund', async () => {
  const e = await failure(animate({ [`POST ${APP}/status`]: job('failed') }).run);
  expect(e.code).toBe('rejected'); expect(e.message).toMatch(/refunded/);
});
it('rides out a 429 and a dropped connection while polling', async () => {
  const t = animate({ [`POST ${APP}/status`]: (_: unknown, n: number) => [json({}, 429, { 'Retry-After': '30' }), new TypeError('Failed to fetch'), json({}, 502)][n - 1] ?? job('completed', { count: 1 }) });
  const before = Date.now(); await settle(t.run);
  expect(Date.now() - before).toBeGreaterThan(30_000); expect(t.to(`POST ${APP}/submit`)).toHaveLength(1);
});
it('pays for nothing when a file could not be uploaded or has no secure address', async () => {
  for (const reply of [json({ error: 'Could not open the photo.' }, 422), json({}, 500), json({ url: 'http://plain.example.com/x' }), json({})]) {
    const t = animate({ [`POST ${APP}/upload`]: reply }); await failure(t.run); expect(t.to(`POST ${APP}/submit`)).toEqual([]);
  }
});
it('stops polling on cancel and warns about the charge', async () => {
  const t = animate({ [`POST ${APP}/status`]: job('processing') });
  t.run.catch(() => {});
  await advance(40_000); expect(t.to(`POST ${APP}/status`).length).toBeGreaterThan(0);
  t.stop.abort(); const e = await failure(t.run); const n = t.calls.length;
  await advance(20_000);
  expect(e.code).toBe('cancelled'); expect(e.message).toMatch(/may finish and incur a charge/); expect(t.calls).toHaveLength(n);
});
it('times out after ten minutes', async () => {
  expect((await failure(animate({ [`POST ${APP}/status`]: job('processing') }).run)).code).toBe('timeout');
});
it('does not accept a finished job without a file, or a file of another kind', async () => {
  for (const over of [{ [`POST ${APP}/status`]: job('completed') }, { [`POST ${APP}/status`]: job('completed', { count: 1 }), [`POST ${APP}/download`]: bytes('text/html') }]) {
    const t = animate(over); await failure(t.run); expect(t.to(`POST ${APP}/submit`)).toHaveLength(1);
  }
});
it('creates an image only after the charge was confirmed', async () => {
  const s = server({ ...routes(), [`POST ${APP}/download`]: bytes('image/png') }); const { ctx } = context(s.fetch, { token: TOKEN });
  await expect(imagineart.image!.create({ prompt: 'a red door', aspect: '9:16' }, ctx)).rejects.toThrow(/confirm the charge/); expect(s.calls).toEqual([]);
  const { image } = await settle(imagineart.image!.create({ prompt: ' a red door ', aspect: '9:16', approved: true }, ctx));
  expect(image.type).toBe('image/png');
  expect(s.calls[0]!.body).toEqual({ model: 'imagineart-2.0', type: 'image', confirmed: true, rights: true, input: { prompt: 'a red door', aspect_ratio: '9:16' } });
});
it('rounds the estimate up to whole seconds', () => {
  expect(imagineart.talkingPhoto!.estimate({ durationSec: 9.1, resolution: '720p' }).usd).toBe(0.36);
  expect(imagineart.talkingPhoto!.estimate({ durationSec: 9.1, resolution: '480p' }).usd).toBe(0.18);
});
