import { useState } from 'react';
import { encodeWav } from '@openheygen/studio-core';
import { captionSpeech } from '@openheygen/providers';
import { Button, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import type { Media } from '../../modules/common/files.tsx';
import { extractSpeech, transcribeWords, type SpeechPart } from '../common/transcribe.ts';
import { LANGUAGES } from '../common/languages.ts';
import type { useTask } from '../common/use-task.ts';
import { spokenLines, type CaptionLine } from './caption-track.ts';

export function CaptionTranscription({ media, task, locked, onCues, language, onLanguage, onWords, advanced, onAdvanced }: {
  media: Media;
  task: ReturnType<typeof useTask>;
  locked: boolean;
  onCues: (rows: CaptionLine[]) => void;
  language?: string;
  onLanguage?: (language: string) => void;
  onWords?: (words: SpeechPart[], language: string) => void;
  advanced?: boolean;
  onAdvanced?: (open: boolean) => void;
}) {
  const app = useApp();
  const [status, report] = useState('');
  const [key, change] = useState('');
  const saved = app.credentialsFor(captionSpeech.id).apiKey;
  const name = captionSpeech.name;
  const run = (remote: boolean) => {
    const data = remote
      ? 'Send the audio to ' + name + '? The service may store the audio and transcript and charge your account, even if you cancel. The exact cost is unknown.'
      : 'Load Whisper Tiny from Hugging Face? Your recording stays on this device.';
    if (!confirm(data + ' This replaces the current captions.')) return;
    void task.run(async ({ signal }) => {
      report('Reading the audio track…');
      if (!remote) {
        let spoken = '';
        const words = await transcribeWords(media, signal, report, language, label => { spoken = label; });
        signal.throwIfAborted();
        onCues(spokenLines(words, media.seconds));
        onWords?.(words, spoken);
        return;
      }
      const samples = await extractSpeech(media, signal);
      signal.throwIfAborted();
      const audio = encodeWav({ samples, sampleRate: 16000, durationSec: media.seconds });
      const words = await captionSpeech.transcribe(audio, {
        signal, credentials: { apiKey: key.trim() || saved || '' },
        onProgress: (p) => report(p.note || 'Waiting for the transcript…'),
      });
      signal.throwIfAborted();
      const parts = words.map(({start, end, ...word}) => ({...word, timestamp:[start, end] as [number, number]}));
      onCues(spokenLines(parts, media.seconds));
      onWords?.(parts, '');
    });
  };
  return (
    <section className="ht-transcribe" aria-label="Automatic captions">
      {media.seconds > 3600 ?
        <p>Automatic captions work on videos up to one hour. Import subtitles instead.</p> :
        <>
          <small>Transcribe privately with Whisper Tiny. The first use downloads a 44 MB speech model.</small>
          {onLanguage && <label>Spoken language for Whisper
            <select disabled={locked} value={language || ''} onChange={e => onLanguage(e.target.value)}>
              <option value="">Detect automatically</option>
              {LANGUAGES.map(label => <option key={label}>{label}</option>)}
            </select>
          </label>}
          {task.busy ?
            <div className="ht-actions"><Button onClick={task.cancel}>Cancel transcription</Button>
              <small role="status">{status}</small></div> :
            <Button variant="primary" disabled={locked} onClick={() => run(false)}>Automatic transcription</Button>}
          <details open={advanced} onToggle={event => {
            if (event.currentTarget.open !== advanced) onAdvanced?.(event.currentTarget.open);
          }}>
            <summary>Advanced · Speaker labels with my own key</summary>
            <p>{name} receives the audio, can store it and may charge you. It marks speaker changes and words to review.
              Cancelling stops the transfer or wait. The service may finish the job.</p>
            <label>
              {name} API key
              <input type="password" autoComplete="off" value={key} disabled={locked}
                placeholder={saved ? 'Use the key from AI sources' : 'Only used here'}
                onChange={e => change(e.target.value)} />
            </label>
            <small><a href={captionSpeech.keyUrl} target="_blank" rel="noreferrer">Set up a key</a> with speech-to-text access. Drafts never include your key.</small>
            <Button disabled={locked || !(key.trim() || saved)} onClick={() => run(true)}>Transcribe with {name}</Button>
          </details>
          {task.error && <Notice tone="danger">{task.error} Check your connection or import subtitles.</Notice>}
        </>
      }
    </section>
  );
}
