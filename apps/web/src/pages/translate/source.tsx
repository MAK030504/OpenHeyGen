import { useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import type { Media } from '../../modules/common/files.tsx';
import { mediaTimes, type MediaTimes } from '../../modules/common/media-times.ts';
import { useTask } from '../common/use-task.ts';

/** Read the same MP4Box/WebM index used by the exporter, only when requested. */
export function SourceTiming({ media }: { media: Media }) {
  const task = useTask();
  const [index, set] = useState<MediaTimes>();
  const inspect = () => task.run(async ({signal}) => {
    const times = await mediaTimes(await media.blob.arrayBuffer());
    signal.throwIfAborted();
    set(times);
  });
  return <div className="pg-row">
    <span className="small muted">{media.width} × {media.height} · {media.seconds.toFixed(3)} s</span>
    {!index ? <Button variant="quiet" disabled={task.busy} onClick={inspect}>
      {task.busy ? 'Reading timing…' : 'Check source timing'}
    </Button> : <span className="small muted">
      {index.frames.length ? `${index.frames.length} frames · source timestamps` : 'No frame index · exports use 30 fps'}
      {index.hasAudio === false ? ' · No audio track' : index.hasAudio ? ` · Audio starts at ${index.audioStart.toFixed(3)} s` : ''}
    </span>}
    {task.error && <Notice tone="warn">{task.error}</Notice>}
  </div>;
}
