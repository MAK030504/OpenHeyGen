import { expect, it } from 'vitest';
import { elevenlabs } from '../src/adapters/elevenlabs.ts';
import { imageRunners } from '../src/adapters/image-runner.ts';
import { server, bytes, json, context } from './helpers.ts';

const lab = elevenlabs.voice!.lab!;
const file = new File(['test'], 'test.wav', { type: 'audio/wav' });
const base = 'POST https://api.elevenlabs.io/v1/';
const credentials = { apiKey: 'test' };
it('requires explicit own-voice consent before any upload', async () => {
  const mock = server({});
  const { ctx } = context(mock.fetch, credentials);
  await expect(lab.clone({ file, name: 'My voice', confirmedOwnVoice: false }, ctx)).rejects.toMatchObject({
    code: 'invalid-input',
  });
  await expect(lab.convert({ file, voiceId: 'test', confirmedOwnVoice: false }, ctx)).rejects.toMatchObject({
    code: 'invalid-input',
  });
  expect(mock.calls).toHaveLength(0);
});
it('preserves verification requirements and posts audio using multipart', async () => {
  const mock = server({
    [base + 'voices/add']: json({ voice_id: 'id', requires_verification: true }),
    [base + 'voice-changer/id']: bytes('audio/mpeg'),
  });
  const { ctx } = context(mock.fetch, credentials);
  expect(await lab.clone({ file, name: 'My voice', confirmedOwnVoice: true }, ctx)).toEqual({
    id: 'id',
    requiresVerification: true,
  });
  expect((mock.calls[0]?.body as FormData).get('files')).toBeInstanceOf(File);
  const output = await lab.convert({ file, voiceId: 'id', confirmedOwnVoice: true }, ctx);
  expect(output.type).toBe('audio/mpeg');
  expect((mock.calls[1]?.body as FormData).get('audio')).toBeInstanceOf(File);
});
it('only saves a chosen design after the preview request', async () => {
  const mock = server({
    [base + 'text-to-voice/design']: json({
      previews: [{ audio_base_64: btoa('sample'), generated_voice_id: 'preview' }],
    }),
    [base + 'text-to-voice']: json({ voice_id: 'saved' }),
  });
  const { ctx } = context(mock.fetch, credentials);
  const description = 'A calm, warm and expressive speaker';
  const samples = await lab.design(description, ctx);
  expect(await samples[0]!.audio.text()).toBe('sample');
  expect(mock.calls).toHaveLength(1);
  expect(await lab.save({ name: 'Design', description, previewId: samples[0]!.id }, ctx)).toBe('saved');
  expect(mock.calls[1]?.body).toMatchObject({ generated_voice_id: 'preview' });
});
it('restricts image-to-image edits to a local checkpoint', async () => {
  const mock = server({ 'POST http://127.0.0.1:8789/generate': json({ image: 'data:image/png;base64,YQ==' }) });
  const { ctx } = context(mock.fetch, { token: 'test', model: 'my-model' });
  const editors = imageRunners.filter((r) => r.image?.edit);
  expect(editors).toHaveLength(1);
  const result = await editors[0]!.image!.edit!(
    { image: 'data:image/png;base64,YQ==', strength: 0.2, aspect: '1:1', prompt: 'test' },
    ctx,
  );
  expect(await result.image.text()).toBe('a');
  expect(mock.calls[0]?.body).toMatchObject({ strength: 0.2, provider: 'comfyui', model: 'my-model' });
});
