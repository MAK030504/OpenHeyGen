import { useRef } from 'react';
import { useUrl } from '../common/files.tsx';

interface Props {
  original: string;
  result: Blob;
  seconds: number;
  at: number;
  onSeek: (seconds: number) => void;
}

/** A single playhead compares source and output at the same presentation time. */
export function Compare({ original, result, seconds, at, onSeek }: Props) {
  const after = useUrl(result);
  const left = useRef<HTMLVideoElement>(null), right = useRef<HTMLVideoElement>(null);
  const seek = (time: number) => {
    onSeek(time);
    for (const movie of [left.current, right.current]) {
      if (movie && Number.isFinite(movie.duration)) movie.currentTime = Math.min(time, movie.duration);
    }
  };
  return <section className="rx-compare" aria-label="Compare videos">
    <div>
      <h3>Original</h3>
      <video ref={left} src={original || undefined} muted playsInline preload="auto" onLoadedMetadata={() => seek(at)} />
    </div>
    <div>
      <h3>Remix</h3>
      <video ref={right} src={after || undefined} muted playsInline preload="auto" onLoadedMetadata={() => seek(at)} />
    </div>
    <label>Compare at {at.toFixed(2)} seconds
      <input type="range" min={0} max={seconds} step=".01" value={at} onChange={e => seek(+e.target.value)} />
    </label>
  </section>;
}
