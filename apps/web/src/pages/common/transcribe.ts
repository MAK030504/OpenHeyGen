import type { Cue } from '../../modules/clipping/segments.ts';
import type { Media } from '../../modules/common/files.tsx';

export interface SpeechPart {
  text: string;
  timestamp: [number | null, number | null];
}
export type SpeechReply = { error: string } | { progress: string } | { parts: SpeechPart[] };

export function toCues(parts: SpeechPart[], duration: number) {
  const rows: Cue[] = [];
  let group: Cue | undefined;
  const flush = () => {
    if (group && group.text && group.end > group.start) rows.push(group);
    group = undefined;
  };
  for (const [index, word] of parts.entries()) {
    const value = word.text.trim();
    if (!value) continue;
    const from = Math.max(0, word.timestamp[0] ?? group?.end ?? rows.at(-1)?.end ?? 0);
    const finish = word.timestamp[1] ?? parts[index + 1]?.timestamp[0] ?? Math.min(duration, from + 2);
    if (!Number.isFinite(finish) || !Number.isFinite(from) || from >= duration) continue;
    const to = Math.min(duration, Math.max(from + 0.04, finish));
    if (group && (from - group.end > 0.65 || to - group.start > 4 || group.text.length + value.length > 58)) flush();
    if (!group) group = { start: Math.max(from, rows.at(-1)?.end ?? 0), end: to, text: value };
    else {
      group.end = Math.max(to, group.end);
      group.text += /^\s/.test(word.text) ? ' ' + value : value;
    }
    if (/[.!?。！？]$/u.test(value)) flush();
  }
  flush();
  return rows;
}

/** Mix and downsample the audio track in small blocks, preserving offsets and gaps. */
export async function extractSpeech(media: Media, signal: AbortSignal, sampleRate = 16000) {
  if (media.seconds > 3600) throw Error('Use a clip up to 60 minutes or load timed subtitles.');
  const { Input, ALL_FORMATS, BlobSource, AudioBufferSink } = await import('mediabunny');
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media.blob) });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) throw Error('No decodable audio track. Import a transcript or try another video.');
    const zero = await input.getFirstTimestamp(),
      samples = new Float32Array(Math.ceil(media.seconds * sampleRate));
    let peak = 0;
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
      signal.throwIfAborted();
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
      const offset = (timestamp - zero) * sampleRate,
        step = buffer.sampleRate / sampleRate;
      const end = Math.min(samples.length, Math.round(offset + buffer.length / step));
      for (let i = Math.max(0, Math.round(offset)); i < end; i++) {
        const start = Math.max(0, Math.round((i - offset) * step));
        const stop = Math.min(buffer.length, Math.max(start + 1, Math.round((i + 1 - offset) * step)));
        if (start >= stop) continue;
        let sum = 0;
        for (let j = start; j < stop; j++) for (const channel of channels) sum += channel[j]!;
        samples[i] = sum / ((stop - start) * channels.length);
        peak = Math.max(peak, Math.abs(samples[i]!));
      }
    }
    if (peak < 0.0001) throw Error('The audio track is silent. Choose a clip with speech.');
    return samples;
  } finally {
    input.dispose();
  }
}

export async function transcribeWords(media: Media, signal: AbortSignal, onProgress: (label: string) => void) {
  onProgress('Reading the audio track…');
  const audio = await extractSpeech(media, signal);
  signal.throwIfAborted();
  return new Promise<SpeechPart[]>((resolve, reject) => {
    const worker = new Worker(new URL('./transcribe-worker.ts', import.meta.url), { type: 'module' });
    const cancel = () => {
      worker.terminate();
      reject(signal.reason);
    };
    const close = () => {
      signal.removeEventListener('abort', cancel);
      worker.terminate();
    };
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = (e) => {
      close();
      reject(Error(e.message || 'Could not start the local speech worker.'));
    };
    worker.onmessage = ({ data }: MessageEvent<SpeechReply>) => {
      if ('progress' in data) {
        onProgress(data.progress);
        return;
      }
      close();
      if ('error' in data) {
        reject(Error(data.error));
        return;
      }
      if (data.parts.length) resolve(data.parts);
      else reject(Error('No speech detected. Try importing timed subtitles.'));
    };
    onProgress('Loading the local speech model…');
    worker.postMessage(audio, [audio.buffer]);
  });
}

export async function transcribe(media: Media, signal: AbortSignal, onProgress: (label: string) => void) {
  const cues = toCues(await transcribeWords(media, signal, onProgress), media.seconds);
  if (!cues.length) throw Error('No speech detected. Try importing timed subtitles.');
  return cues;
}
