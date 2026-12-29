// Adapted from https://github.com/elevenlabs/elevenlabs-js/tree/cfba5ca6583732b45c6ead07b4ba9496765a53d7/src/api/resources/voices
// MIT. See apps/web/public/licenses/voice-lab.txt. Keep the upstream request interfaces and states,
// using the studio's credential handling, native multipart files and cancellable transport.
import type { ProfessionalVoices, RunContext, VoiceLab } from '@openheygen/contracts';
import { at, setting, submit, textAt, type Client } from '../../http.ts';
import type { CreatePvcVoiceRequest } from './CreatePvcVoiceRequest.ts';
import { FineTuningResponseStateValue as State } from './FineTuningResponseStateValue.ts';

const withdrawn = new Set<string>();
const storageKey = (id: string) => 'ov.withdrawn.elevenlabs.' + id;
export function isRevoked(id: string) {
  if (withdrawn.has(id)) return true;
  try { return globalThis.localStorage?.getItem(storageKey(id)) === '1'; } catch { return false; }
}
export function checkVoice(c: Client, id: string) {
  if (isRevoked(id)) throw c.fail('invalid-input', 'This voice was withdrawn. Choose another voice.');
  if (!id || id === '.' || id === '..') throw c.fail('invalid-input', 'Choose a valid voice.');
}
function own(c: Client, confirmed: boolean) {
  if (confirmed !== true) throw c.fail('invalid-input', 'Confirm that this is your own voice first.');
}
function ok(c: Client, reply: unknown) {
  if (at(reply, 'status') !== 'ok') throw c.fail('unknown', 'The provider did not confirm this change. Check the voice before retrying.');
}
async function owned(c: Client, id: string) {
  checkVoice(c, id);
  const result = await c.get('/v1/voices/' + encodeURIComponent(id));
  if (at(result, 'voice_id') !== id || at(result, 'is_owner') !== true)
    throw c.fail('auth', 'Only the owner can manage this voice. Check the account in AI sources.');
  return result;
}

const pvc = (id: string) => '/v1/voices/pvc/' + encodeURIComponent(id);
const remove = (c: Client, path: string) => c.read(path, { method: 'DELETE' }, async res => ok(c, await res.json()));
const busy = (state: string) => ['queued', 'fine_tuning', 'delayed'].includes(state);

export function voiceTools(
  connect: (ctx: RunContext) => Client,
  model: string,
  requireRecording: (c: Client, file: File, confirmed: boolean) => void,
): Pick<VoiceLab, 'professional' | 'stream' | 'revoke' | 'isRevoked'> {
  const professional: ProfessionalVoices = {
    async create({ name, language, confirmedOwnVoice }, ctx) {
      const c = connect(ctx);
      own(c, confirmedOwnVoice);
      if (!name.trim() || !/^[a-z]{2,3}$/.test(language)) throw c.fail('invalid-input', 'Choose a language and name the voice.');
      const body: CreatePvcVoiceRequest = { name: name.trim(), language };
      return c.need(await c.post('/v1/voices/pvc', body), 'voice_id');
    },
    async inspect(id, ctx) {
      const c = connect(ctx);
      const result = await owned(c, id);
      if (at(result, 'category') !== 'professional') throw c.fail('invalid-input', 'Choose a professional voice.');
      const state = textAt(result, 'fine_tuning.state.' + model);
      const training = Object.values(State).find(v => v === state) ?? (state ? 'unknown' : State.NotStarted);
      const verified = at(result, 'voice_verification.is_verified');
      const allowed = at(result, 'fine_tuning.is_allowed_to_fine_tune');
      const samples = at(result, 'samples');
      const message = textAt(result, 'fine_tuning.message.' + model);
      return {
        id, name: c.need(result, 'name'), training,
        verified: verified === true,
        canTrain: !busy(training) && training !== 'unknown' && allowed !== false &&
          (verified === true || (verified == null && allowed === true)),
        samples: Array.isArray(samples) ? samples.map(sample => ({
          id: c.need(sample, 'sample_id'),
          name: textAt(sample, 'file_name') ?? 'Voice sample',
          seconds: typeof sample?.duration_secs === 'number' ? sample.duration_secs : undefined,
        })) : [],
        message: message && c.clean(message),
      };
    },
    async upload(id, files, confirmed, ctx) {
      const c = connect(ctx);
      own(c, confirmed);
      if (!files.length || files.some(file => !file.size || !file.type.startsWith('audio/')))
        throw c.fail('invalid-input', 'Select audio files with only your voice.');
      const profile = await professional.inspect(id, ctx);
      if (busy(profile.training)) throw c.fail('invalid-input', 'Wait for training to finish before changing the recordings.');
      const body = new FormData();
      for (const file of files) body.append('files', file);
      ctx.onProgress?.({ phase: 'uploading', note: 'Sending your recordings…' });
      const rows = await c.postForm(pvc(id) + '/samples', body);
      if (!Array.isArray(rows) || !rows.length) throw c.fail('unknown', 'Check your recordings before uploading them again.');
    },
    async removeSample(id, sampleId, ctx) {
      const c = connect(ctx);
      const profile = await professional.inspect(id, ctx);
      if (busy(profile.training) || !profile.samples.some(s => s.id === sampleId) || !/^[\w-]+$/.test(sampleId))
        throw c.fail('invalid-input', 'Refresh this voice before changing the recordings.');
      await remove(c, pvc(id) + '/samples/' + encodeURIComponent(sampleId));
    },
    async challenge(id, ctx) {
      const c = connect(ctx);
      const profile = await professional.inspect(id, ctx);
      if (!profile.samples.length) throw c.fail('invalid-input', 'Upload your recordings before verification.');
      return c.read(pvc(id) + '/captcha', {cache: 'no-store'}, async res => {
        // The web API may deliver the image as binary or as base64 text.
        let bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes[0] !== 137 && bytes[0] !== 255) {
          try {
            const encoded = new TextDecoder().decode(bytes).trim().replace(/^"|"$/g, '');
            bytes = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
          } catch { throw c.fail('unknown', 'The verification image could not be opened. Request another one.'); }
        }
        const png = bytes[0] === 137 && bytes[1] === 80;
        if (!png && !(bytes[0] === 255 && bytes[1] === 216)) throw c.fail('unknown', 'No verification image was returned.');
        return new Blob([bytes], {type: png ? 'image/png' : 'image/jpeg'});
      });
    },
    async verify(id, recording, confirmed, ctx) {
      const c = connect(ctx);
      requireRecording(c, recording, confirmed);
      await owned(c, id);
      const body = new FormData();
      body.append('recording', recording);
      ok(c, await c.postForm(pvc(id) + '/captcha', body));
    },
    async train(id, confirmed, ctx) {
      const c = connect(ctx);
      own(c, confirmed);
      const status = await professional.inspect(id, ctx);
      if (!status.samples.length || !status.canTrain)
        throw c.fail('rejected', 'Check your recordings, verification and training status first.');
      ok(c, await c.post(pvc(id) + '/train', { model_id: model }));
    },
  };
  return {
    professional, isRevoked,
    async revoke(id, ctx) {
      const c = connect(ctx);
      await owned(c, id);
      await remove(c, '/v1/voices/' + encodeURIComponent(id));
      withdrawn.add(id);
      try { globalThis.localStorage?.setItem(storageKey(id), '1'); } catch { /* Still blocked in this session. */ }
    },
    async stream(id, input, play, ctx) {
      const c = connect(ctx);
      checkVoice(c, id);
      const conversion = 'file' in input;
      let init: RequestInit;
      if (conversion) {
        requireRecording(c, input.file, input.confirmedOwnVoice);
        const body = new FormData();
        body.append('audio', input.file);
        body.append('model_id', 'eleven_multilingual_sts_v2');
        init = { method: 'POST', body };
      } else {
        if (!input.text.trim() || input.text.length > 5000) throw c.fail('invalid-input', 'Enter up to 5,000 characters.');
        init = { method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({text: input.text, model_id: setting(ctx, 'model', model)}) };
      }
      const path = '/v1/' + (conversion ? 'voice-changer/' : 'text-to-speech/') + encodeURIComponent(id) + '/stream?output_format=pcm_16000';
      ctx.onProgress?.({phase: conversion ? 'uploading' : 'running', note: 'Waiting for the first audio…'});
      await submit(ctx, 'elevenlabs', 'ElevenLabs', () => c.read(path, init, async res => {
        if (!res.body || /json|text|mpeg|wav/i.test(res.headers.get('Content-Type') ?? ''))
          throw c.fail('unknown', 'The voice source did not return a speech stream.');
        const reader = res.body.getReader();
        const rate = 16000;
        let bytes = 0;
        let first: number | undefined;
        const cancel = () => { void reader.cancel().catch(() => {}); };
        ctx.signal.addEventListener('abort', cancel, { once: true });
        try {
          while (true) {
            const { done, value } = await reader.read();
            ctx.signal.throwIfAborted();
            checkVoice(c, id);
            if (done) break;
            if (!value.length) continue;
            // A transport chunk may split a little-endian signed sample in half.
            const data = first === undefined ? value : new Uint8Array(value.length + 1);
            if (first !== undefined) { data[0] = first; data.set(value, 1); }
            const view = new DataView(data.buffer, data.byteOffset, data.length);
            const samples = new Float32Array(Math.floor(data.length / 2));
            for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
            first = data.length % 2 ? data[data.length - 1] : undefined;
            bytes += value.length;
            if (samples.length) play(samples, rate);
            ctx.onProgress?.({phase:'downloading', note: (bytes / 2 / rate).toFixed(1) + ' seconds received'});
          }
          const expected = Number(res.headers.get('Content-Length'));
          if (!bytes || first !== undefined || (expected && expected !== bytes))
            throw c.fail('network', 'The audio stream ended early. No partial recording was saved.');
        } finally {
          ctx.signal.removeEventListener('abort', cancel);
          cancel();
          reader.releaseLock();
        }
      }));
    },
  };
}
