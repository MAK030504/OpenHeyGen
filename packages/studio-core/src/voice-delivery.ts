import type { VoiceChoice, VoiceRequest } from '@openheygen/contracts';
import type { BoundProvider } from './api.ts';
import { padAudio, type DecodedAudio } from './audio.ts';
import { chunkScript, type ChunkLimits } from './speech.ts';

export function voiceSpeedRange(source: BoundProvider | null) {
  const stage = source?.adapter.voice;
  if (source && stage?.fixedSpeed?.(source.credentials)) return { min: 1, max: 1 };
  return stage?.speed ?? { min: .5, max: 2 };
}

/** Keep previews, estimates and the generated scene on exactly the same source settings. */
export function voiceRequest({ voiceId, speed, tuning }: VoiceChoice, text: string): VoiceRequest {
  return { text, voiceId, speed, ...(tuning && { tuning }) };
}

type PitchProcessor = (audio: DecodedAudio, semitones: number, signal: AbortSignal) => Promise<DecodedAudio>;
let shiftPitch: PitchProcessor | undefined;
export function setPitchProcessor(processor?: PitchProcessor) { shiftPitch = processor; }

/** Split before applying provider limits so only the final chunk of a phrase gets silence. */
export function voicePhrases(text: string, pauseSec: number | undefined, limits: ChunkLimits) {
  if (pauseSec && (!Number.isFinite(pauseSec) || pauseSec < .1 || pauseSec > 3))
    throw Error('Choose a pause between 0.1 and 3 seconds.');
  const lines = pauseSec ? text.split(/…+/u) : [text];
  return lines.flatMap((line, index) => {
    const chunks = chunkScript(line, limits);
    return chunks.map((text, at) => ({
      text, after: index < lines.length - 1 && at === chunks.length - 1 ? pauseSec ?? 0 : 0,
    }));
  });
}

export async function shapePhrase(audio: DecodedAudio, pitch: number | undefined, after: number, signal: AbortSignal) {
  signal.throwIfAborted();
  if (pitch) {
    if (!Number.isFinite(pitch) || Math.abs(pitch) > 6) throw Error('Choose a pitch within six semitones.');
    if (!shiftPitch) throw Error('Open the browser studio to change pitch.');
    audio = await shiftPitch(audio, pitch, signal);
  }
  signal.throwIfAborted();
  return after ? padAudio(audio, audio.durationSec + after) : audio;
}
