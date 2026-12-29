import type { Cue } from '../../modules/clipping/segments.ts';

export type Cut = { start: number; end: number; label: string };
export type Span = { from: number; until: number; at: number };
export type CleanupEngine = (samples: Float32Array, sampleRate: number, reduction: number, signal: AbortSignal) => Promise<Float32Array>;
export const RATE = 48000;
export const MAX_SECONDS = 300;

/** Root mean square in 20 ms windows. The original stays intact while editing. */
export function levels(samples: Float32Array, rate = RATE) {
  const size = Math.round(rate / 50);
  const energy = new Float32Array(Math.ceil(samples.length / size));
  for (let i = 0; i < energy.length; i++) {
    const from = i * size, end = Math.min(from + size, samples.length);
    let sum = 0;
    for (let j = from; j < end; j++) sum += samples[j]! ** 2;
    energy[i] = Math.sqrt(sum / (end - from));
  }
  return energy;
}

/** Keep a little breath on both sides and avoid cutting an entirely quiet file. */
export function pauses(energy: Float32Array, minSeconds: number, thresholdDb: number): Cut[] {
  const floor = 10 ** (thresholdDb / 20);
  if (!energy.some(n => n >= floor)) return [];
  const cuts: Cut[] = [];
  for (let i = 0; i < energy.length;) {
    if (energy[i]! >= floor) { i++; continue; }
    const start = i;
    while (i < energy.length && energy[i]! < floor) i++;
    if (i - start >= minSeconds * 50) {
      const from = start === 0 ? 0 : start + 5;
      const to = i === energy.length ? i - 1 : i - 5;
      if (to > from) cuts.push({ start: from / 50, end: to / 50, label: 'Pause' });
    }
  }
  return cuts;
}

/** Only whole timed words or whole filler-only subtitles are safe to mark. */
export function fillers(cues: Cue[], seconds: number): Cut[] {
  return cues.flatMap(({text, start, end}) => {
    const word = text.trim().toLowerCase().replace(/^[.,!?…\s]+|[.,!?…\s]+$/g, '');
    if (!/^(?:u+h+|u+m+|erm+|hmm+|uhm+|you know)$/.test(word) ||
      !(start >= 0 && end > start && end <= seconds + .01 && end - start <= 1.5)) return [];
    return [{start, end: Math.min(seconds, end), label: 'Filler “' + word + '”'}];
  });
}

/** Sample offsets shared by the audio splice and the video frame iterator. */
export function keepRanges(cuts: Cut[], length: number, rate = RATE) {
  const spans: Span[] = [];
  let cursor = 0, at = 0;
  for (const {start, end} of [...cuts].sort((a,b) => a.start-b.start)) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > length / rate + .001)
      throw Error('Each cut must start and end inside the recording.');
    const until = Math.min(length, Math.round(start * rate));
    if (until > cursor) { spans.push({from: cursor, until, at}); at += until - cursor; }
    cursor = Math.max(cursor, Math.round(end * rate));
  }
  if (cursor < length) { spans.push({from: cursor, until: length, at}); at += length - cursor; }
  if (at < .1 * rate) throw Error('Keep at least 0.1 seconds of audio.');
  return { spans, length: at };
}

export function splice(samples: Float32Array, timeline: ReturnType<typeof keepRanges>, normalize: boolean) {
  const audio = new Float32Array(timeline.length);
  let peak = 0;
  for (const {from, until, at} of timeline.spans) {
    const ramp = Math.min(240, Math.floor((until - from) / 2));
    for (let i = from; i < until; i++) {
      const fade = ramp === 0 ? 1 : Math.min(1, from ? (i - from) / ramp : 1,
        until < samples.length ? (until - 1 - i) / ramp : 1);
      const value = samples[i]! * fade;
      peak = Math.max(peak, Math.abs(value));
      audio[at + i - from] = value;
    }
  }
  // Peak normalization is capped at +12 dB so a quiet room cannot become deafening.
  if (normalize && peak > 0) {
    const gain = Math.min(4, .89 / peak);
    for (let i = 0; i < audio.length; i++) audio[i]! *= gain;
  }
  return audio;
}

export async function clean(samples: Float32Array, cuts: Cut[], reduction: number, normalize: boolean,
  signal: AbortSignal, engine: CleanupEngine) {
  signal.throwIfAborted();
  const timeline = keepRanges(cuts, samples.length);
  const filtered = reduction ? await engine(samples, RATE, reduction, signal) : samples;
  signal.throwIfAborted();
  if (filtered.length !== samples.length) throw Error('The noise filter changed the recording length.');
  return { audio: splice(filtered, timeline, normalize), timeline };
}

export function* sourceTimes(timeline: ReturnType<typeof keepRanges>, start: number, videoStart: number) {
  let index = 0;
  for (let i = 0; i < timeline.length / RATE * 24; i++) {
    const offset = i * RATE / 24;
    while (index + 1 < timeline.spans.length && timeline.spans[index+1]!.at <= offset) index++;
    const span = timeline.spans[index]!;
    yield Math.max(videoStart, start + (span.from + offset - span.at) / RATE);
  }
}
