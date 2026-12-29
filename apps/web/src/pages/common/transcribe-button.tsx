import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import type { Media } from '../../modules/common/files.tsx';
import type { Cue } from '../../modules/clipping/segments.ts';
import { transcribeWords, toCues, type SpeechPart } from './transcribe.ts';
import { useTask } from './use-task.ts';

export function TranscribeButton({ media, onCues, disabled, language, onWords, onBusy }: {
  media: Media;
  onCues: (rows: Cue[]) => void;
  disabled?: boolean;
  language?: string;
  onWords?: (words: SpeechPart[], language:string, rows:Cue[]) => void;
  onBusy?: (busy:boolean)=>void;
}) {
  const task = useTask(),
    [status, set] = useState('');
  useEffect(() => {
    task.cancel();
  }, [media, task.cancel]);
  useEffect(() => { onBusy?.(task.busy); }, [task.busy,onBusy]);
  const run = () => {
    if (
      !confirm(
        'Transcribe on this device? This loads Whisper Tiny from Hugging Face (44 MB on first use) and replaces any current subtitles. Audio and video stay in this browser.',
      )
    )
      return;
    void task.run(async ({ signal }) => {
      let spoken = '';
      const words = await transcribeWords(media, signal, set, language, value=>{spoken=value;});
      const data = toCues(words,media.seconds);
      if (!data.length) throw Error('No speech detected. Try importing timed subtitles.');
      signal.throwIfAborted();
      if (onWords) onWords(words, spoken, data);
      else onCues(data);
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
