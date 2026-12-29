/** Synchronous single-track result, https://elevenlabs.io/docs/api-reference/speech-to-text/convert */
import type { RunContext, WordTiming } from '@openheygen/contracts';
import { at, createClient, secretFrom, submit } from '../http.ts';
import { elevenlabs } from './elevenlabs.ts';

const { id, name, keyUrl } = elevenlabs.manifest;
export interface CaptionWord extends WordTiming {
  speaker?: string;
  review?: boolean;
}

export const captionSpeech = {
  id, name, keyUrl,
  async transcribe(audio: Blob, ctx: RunContext): Promise<CaptionWord[]> {
    const key = secretFrom(ctx, 'apiKey', id, name);
    const client = createClient({
      id, name, ctx, base: 'https://api.elevenlabs.io', secret: key,
      headers: { 'xi-api-key': key }, timeoutMs: 600_000,
    });
    if (!audio.size || audio.type !== 'audio/wav') throw client.fail('invalid-input', 'Choose a clip with a readable audio track.');
    const data = new FormData();
    data.append('file', audio, 'speech.wav');
    data.append('model_id', 'scribe_v2');
    data.append('timestamps_granularity', 'word');
    data.append('diarize', 'true');
    data.append('tag_audio_events', 'false');
    ctx.onProgress?.({ phase: 'uploading', note: 'Sending audio and waiting for the transcript…' });
    const reply = await submit(ctx, id, name, () =>
      client.read('/v1/speech-to-text', {method: 'POST', body: data}, response => response.json()));
    ctx.signal.throwIfAborted();
    const parts: unknown = at(reply, 'words');
    const unreadable = () => client.fail('unknown', 'The service returned incomplete timing. Check the result in your account before trying again.');
    if (!Array.isArray(parts)) throw unreadable();
    const words: CaptionWord[] = [];
    let space = '';
    for (const part of parts) {
      if (part?.type === 'spacing' || (typeof part?.text === 'string' && !part.text.trim())) {
        space = ' ';
        continue;
      }
      const { start, end, text, speaker_id, logprob } = part ?? {};
      if (typeof text !== 'string' || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start)
        throw unreadable();
      words.push({
        start, end, text: space + text,
        speaker: typeof speaker_id === 'string' ? speaker_id : undefined,
        // A review hint based on the returned log probability, never a displayed accuracy score.
        review: Number.isFinite(logprob) && logprob < -1,
      });
      space = '';
    }
    if (!words.length) throw client.fail('invalid-input', 'No speech detected. Check the audio or import a transcript.');
    return words;
  },
};
