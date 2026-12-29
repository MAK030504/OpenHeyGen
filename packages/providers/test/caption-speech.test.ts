import { expect, test } from 'vitest';
import { captionSpeech } from '../src/index.ts';
import { blob, context, json, server } from './helpers.ts';

const endpoint = 'POST https://api.elevenlabs.io/v1/speech-to-text';
const audio = blob('audio/wav');
const credentials = { apiKey: 'local-test-only' };

test('submits audio once and retains speaker boundaries, spacing and review hints', async () => {
  const source = server({ [endpoint]: json({ words: [
    { type: 'word', text: 'How', start: 0, end: 0.3, logprob: -0.01, speaker_id: 'A' },
    { type: 'spacing', text: ' ' },
    { type: 'word', text: 'nice!', start: 0.3, end: 0.8, logprob: -1.3, speaker_id: 'A' },
    { type: 'word', text: 'Yes.', start: 1, end: 1.5, speaker_id: 'B' },
  ] }) });
  const {ctx, progress} = context(source.fetch, credentials);
  expect(await captionSpeech.transcribe(audio, ctx)).toEqual([
    { start: 0, end: 0.3, speaker: 'A', text: 'How', review: false },
    { start: 0.3, end: 0.8, speaker: 'A', text: ' nice!', review: true },
    { start: 1, end: 1.5, speaker: 'B', text: 'Yes.', review: false },
  ]);
  expect(source.calls).toHaveLength(1);
  const { headers, body } = source.calls[0]!;
  expect(headers.get('xi-api-key')).toBe(credentials.apiKey);
  expect(Object.fromEntries(body as FormData)).toEqual({
    file: expect.objectContaining({ name: 'speech.wav', type: 'audio/wav' }),
    model_id: 'scribe_v2', timestamps_granularity: 'word', diarize: 'true', tag_audio_events: 'false',
  });
  expect(progress[0]?.phase).toBe('uploading');
});

test('missing keys, cancelled requests and videos send nothing', async () => {
  const source = server({});
  const {ctx, stop} = context(source.fetch, credentials);
  await expect(captionSpeech.transcribe(audio, {...ctx, credentials: {}})).rejects.toMatchObject({code: 'auth'});
  await expect(captionSpeech.transcribe(blob('video/mp4'), ctx)).rejects.toMatchObject({code: 'invalid-input'});
  stop.abort();
  await expect(captionSpeech.transcribe(audio, ctx)).rejects.toMatchObject({code: 'cancelled'});
  expect(source.calls).toHaveLength(0);
});

test('incomplete word timings cannot overwrite an existing transcript', async () => {
  const source = server({ [endpoint]: json({ words: [{text:'Where?',start:null,end:1}] }) });
  await expect(captionSpeech.transcribe(audio,context(source.fetch,credentials).ctx)).rejects.toThrow(/incomplete timing/);
  expect(source.calls).toHaveLength(1);
});
