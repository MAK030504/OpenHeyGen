import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import type { Media } from '../../modules/common/files.tsx';
import type { Cue } from '../../modules/clipping/segments.ts';
import { transcribe } from './transcribe.ts';
import { useTask } from './use-task.ts';

export function TranscribeButton({ media, onCues, disabled }: { media: Media; onCues: (rows: Cue[]) => void; disabled?: boolean }) {
  const task = useTask(),
    [status, set] = useState('');
  useEffect(() => {
    task.cancel();
  }, [media, task.cancel]);
  const run = () => {
    if (
      !confirm(
        'Transcribe on this device? This loads Whisper Tiny from Hugging Face (about 50 MB on first use) and replaces any current subtitles. Audio and video stay in this browser.',
      )
    )
      return;
    void task.run(async ({ signal }) => {
      const data = await transcribe(media, signal, set);
      signal.throwIfAborted();
      onCues(data);
    });
  };
  return (
    <div>
      <Button disabled={disabled && !task.busy} onClick={task.busy ? task.cancel : run}>
        {task.busy ? 'Cancel transcription' : 'Automatic transcription'}
      </Button>
      {task.busy ? <p role="status">{status}</p> : null}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    </div>
  );
}
