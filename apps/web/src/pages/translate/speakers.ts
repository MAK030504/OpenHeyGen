import type { Media } from '../../modules/common/files.tsx';
import { extractSpeech } from '../common/transcribe.ts';
import type { DubCue } from './dubbing.ts';

// Class order in onnx-community/pyannote-segmentation-3.0/config.json.
// The last three labels mean simultaneous speech, not three extra speakers.
const labels = [[], [1], [2], [3], [1,2], [1,3], [2,3]] as const;
export type Turn = { id: number; start: number; end: number; confidence: number };
type Message = { turns: Turn[] } | { progress: string } | { error: string };

export function suggestSpeakers(rows: DubCue[], turns: Turn[]) {
  return rows.map((cue, index) => {
    if (cue.speaker?.trim()) return cue;
    const scores = new Map<number,number>();
    let simultaneous = 0;
    for (const turn of turns) {
      const seconds = Math.min(cue.end, turn.end) - Math.max(cue.start, turn.start);
      if (seconds <= 0) continue;
      const active = labels[turn.id] || [];
      if (active.length > 1) simultaneous += seconds;
      for (const id of active) scores.set(id, (scores.get(id) ?? 0) + seconds * turn.confidence);
    }
    const names = Array.from(scores).sort((a,b) => b[1] - a[1]).map(([id]) => 'Speaker ' + id);
    if (!names.length) return cue;
    const previous = rows.slice(0,index).filter(c => c.start < cue.end && c.end > cue.start).length;
    return { ...cue, speaker: names[simultaneous ? previous % names.length : 0],
      overlap: simultaneous > .05 ? names : undefined };
  });
}

export async function findSpeakers(media: Media, signal: AbortSignal, progress: (text: string) => void) {
  if (media.seconds > 60 || media.seconds < .2) throw Error('Select a clip between 0.2 and 60 seconds or name speakers by hand.');
  progress('Reading the soundtrack…');
  const audio = await extractSpeech(media, signal);
  signal.throwIfAborted();
  return new Promise<Turn[]>((resolve, reject) => {
    const worker = new Worker(new URL('./speaker-worker.ts',import.meta.url), {type:'module'});
    const end = () => { worker.terminate(); signal.removeEventListener('abort',abort); };
    const abort = () => { end(); reject(signal.reason); };
    signal.addEventListener('abort', abort, { once:true });
    worker.onerror = () => { end(); reject(Error('Could not start speaker detection. Name the speakers below.')); };
    worker.onmessage = ({data}: MessageEvent<Message>) => {
      if ('progress' in data) return progress(data.progress);
      end();
      if ('error' in data) return reject(Error(data.error));
      if (!data.turns.some(t => t.id)) return reject(Error('No speech found. Name the speakers by hand.'));
      resolve(data.turns);
    };
    worker.postMessage(audio, [audio.buffer]);
  });
}
