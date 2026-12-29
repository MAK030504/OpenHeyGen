import type { Voice, VoiceChoice, VoicePreview } from '@openheygen/contracts';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState, useEffect } from 'react';
import { useApp } from '../../services.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { voiceChoice } from '../common/sources.tsx';
import { download, fileName } from '../common/format.ts';

export type LabMode = 'clone' | 'design' | Voice;
function Sample({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return <audio controls src={url || undefined} style={{ maxWidth: '100%' }} />;
}
export function VoiceLabDialog({ mode, close, reload, initialFile, onCreated }: {
  mode: LabMode;
  close: () => void;
  reload: () => void;
  initialFile?: File;
  onCreated?: (voice: VoiceChoice) => void;
}) {
  const app = useApp(),
    task = useTask(),
    source = app.bound('voice'),
    lab = source?.adapter.voice?.lab;
  const design = mode === 'design',
    clone = mode === 'clone',
    convert = typeof mode === 'object';
  const title = design ? 'Design a voice' : clone ? 'Clone my voice' : 'Speak as ' + mode.name;
  const [file, setFile] = useState(initialFile);
  const [grant, setGrant] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [samples, setSamples] = useState<VoicePreview[]>([]);
  const [audio, setAudio] = useState<Blob>();
  const [done, setDone] = useState('');
  const run = (previewId?: string) =>
    task.run(async (ctx) => {
      if (!source || !lab || (!design && (!grant || !file))) return;
      if (file && (!file.type.startsWith('audio/') || !file.size || file.size > 25 * 1024 ** 2))
        throw Error('Choose a nonempty audio file up to 25 MB.');
      const confirmed = window.confirm(
        'Send ' +
          (design ? 'the voice description' : 'your recording') +
          ' to ' +
          source.adapter.manifest.name +
          '? This action may cost credits.' +
          (clone || previewId ? ' It creates a voice in your provider account.' : ''),
      );
      if (!confirmed) return;
      const context = { ...ctx, credentials: source.credentials };
      if (convert && file) {
        const result = await lab.convert({ voiceId: mode.id, file, confirmedOwnVoice: grant }, context);
        ctx.signal.throwIfAborted();
        setAudio(result);
        return;
      }
      if (clone && file) {
        const result = await lab.clone({ file, name: name.trim(), confirmedOwnVoice: grant }, context);
        ctx.signal.throwIfAborted();
        if (!result.requiresVerification) onCreated?.(voiceChoice(source.adapter.manifest.id, { id: result.id, name: name.trim() }));
        setDone(
          result.requiresVerification
            ? 'Complete verification with your voice provider before use.'
            : 'Voice saved to your provider account.',
        );
      } else if (design && previewId) {
        await lab.save({ name: name.trim(), description, previewId }, context);
        ctx.signal.throwIfAborted();
        setDone('Voice saved to your provider account.');
      } else if (design) {
        const previews = await lab.design(description, context);
        ctx.signal.throwIfAborted();
        setSamples(previews);
        return;
      }
      reload();
    });
  return (
    <Modal title={title} open onClose={close}>
      <div className="pg-stack" style={{ display: 'grid', gap: 16 }}>
        {!lab ? (
          <Notice tone="warn">
            Choose a provider that supports voice creation and conversion in{' '}
            <a href="#/settings?stage=voice">AI Sources</a>. Enable the corresponding key permissions.
          </Notice>
        ) : done ? (
          <p role="status">{done}</p>
        ) : (
          <>
            <p className="small muted">
              {source?.adapter.manifest.name} processes {design ? 'your description' : 'the recording'} after
              confirmation. Check your account for rates. Stopping a request may still incur charges.
            </p>
            {!convert && (
              <label className="field">
                Voice name
                <input className="input" value={name} maxLength={80} disabled={task.busy} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            {design ? (
              <label className="field">
                Describe an original voice in 20–1,000 characters
                <textarea
                  className="input"
                  value={description}
                  maxLength={1000}
                  placeholder="An expressive narrator with a warm, resonant tone and measured pace"
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setSamples([]);
                  }}
                  disabled={task.busy}
                />
              </label>
            ) : (
              <>
                <label className="field">
                  Upload your own recording (up to 25 MB)
                  <input
                    className="input"
                    type="file"
                    accept="audio/*"
                    disabled={task.busy}
                    onChange={(e) => {
                      setFile(e.target.files?.[0]);
                      setGrant(false);
                      setAudio(undefined);
                    }}
                  />
                </label>
                {file && <><small>{file.name}</small><Sample blob={file} /></>}
                <label className="pg-choice">
                  <input
                    type="checkbox"
                    checked={grant}
                    disabled={!file || task.busy}
                    onChange={(e) => setGrant(e.target.checked)}
                  />
                  I confirm this recording contains only my own voice. I consent to uploading it for{' '}
                  {clone
                    ? 'creation and storage of a reusable voice clone in my account'
                    : 'conversion into the chosen voice'}
                  .
                </label>
              </>
            )}
            {task.busy ? (
              <>
                <p role="status">{progressText(task.progress, 'Waiting for your voice provider…')}</p>
                <Button onClick={task.cancel}>Stop waiting</Button>
              </>
            ) : (
              <Button
                variant="primary"
                disabled={design ? description.trim().length < 20 : !file || !grant || (clone && !name.trim())}
                onClick={() => run()}
              >
                {design ? 'Generate previews' : clone ? 'Create my voice clone' : 'Convert recording'}
              </Button>
            )}
            {samples.map((s, i) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Sample blob={s.audio} />
                <Button disabled={!name.trim() || task.busy} onClick={() => run(s.id)}>
                  Save voice {i + 1}
                </Button>
              </div>
            ))}
            {audio && (
              <>
                <Sample blob={audio} />
                <Button onClick={() => download(audio, fileName(title, 'mp3'))}>Download MP3</Button>
              </>
            )}
            {task.error && <Notice tone="danger">{task.error}</Notice>}
            {task.warning && <Notice tone="warn">{task.warning}</Notice>}
          </>
        )}
      </div>
    </Modal>
  );
}
