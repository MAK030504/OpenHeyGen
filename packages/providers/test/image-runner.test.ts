import { expect, it } from 'vitest';
import { imageRunners } from '../src/adapters/image-runner.ts';
import { context, json, server } from './helpers.ts';

const base = 'http://127.0.0.1:8789';
const local = imageRunners.find((p) => p.imageRunner?.provider === 'comfyui')!;
const keys = { token: 'test-only', model: 'user.safetensors' };

it('limits install to the local adapter after license acceptance', async () => {
  const s = server({ ['POST ' + base + '/install']: json({ ok: true }, 202) });
  const { ctx } = context(s.fetch, keys);
  await expect(local.imageRunner!.install('demo', false, ctx)).rejects.toMatchObject({ code: 'invalid-input' });
  expect(s.calls).toHaveLength(0);
  await local.imageRunner!.install('demo', true, ctx);
  expect(s.calls[0]!.body).toEqual({ id: 'demo', acceptLicense: true });
  expect(s.calls[0]!.headers.get('Authorization')).toEqual('Bearer test-only');
});

it.each(imageRunners.map((source) => [source.manifest.name, source] as const))('%s sends one image request with explicit routing', async (_, source) => {
  const s = server({ ['POST ' + base + '/generate']: json({ image: 'data:image/png;base64,aW1hZ2U=' }) });
  const { ctx } = context(s.fetch, keys);
  const { image } = await source.image!.create({ prompt: '  A lake ', aspect: '9:16' }, ctx);
  expect(image.type).toBe('image/png');
  expect(await image.text()).toBe('image');
  expect(s.calls).toHaveLength(1);
  expect(s.calls[0]!.body).toEqual({
    provider: source.imageRunner!.provider, prompt: 'A lake', width: 576, height: 1024,
    ...(source === local ? { model: keys.model } : {}),
  });
});

it('rejects invalid status and non-image data without fetching a second URL', async () => {
  const s = server({ 'GET ': json({ error: 'test-only' }), 'POST ': json({ image: 'https://example.invalid/not-a-result' }) });
  const { ctx } = context(s.fetch, keys);
  await expect(local.imageRunner!.status(ctx)).rejects.toMatchObject({ code: 'unknown' });
  await expect(local.image!.create({ prompt: 'A lake', aspect: '1:1' }, ctx)).rejects.toMatchObject({ code: 'unknown' });
  expect(s.calls).toHaveLength(2);
});
