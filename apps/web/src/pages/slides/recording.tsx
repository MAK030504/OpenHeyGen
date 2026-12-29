import { lazy, Suspense, useState } from 'react';
import type { Asset } from '@openheygen/contracts';
import { bindConsent, checkPermission, hasConsent } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useUrl } from '../../modules/common/files.tsx';
import { useApp } from '../../services.tsx';
import { ConsentFields, consentFrom, NO_CONSENT } from '../avatars/consent.tsx';
import { checkAudio } from '../common/check-audio.ts';
import { useTask } from '../common/use-task.ts';

const Recorder = lazy(async () => {
  const [studio] = await Promise.all([import('../../editor/audio.tsx'), import('../../editor/editor.css')]);
  return { default: studio.Recorder };
});

/** Keep one Media reference in each revision, so withdrawing permission also affects old reviews. */
export function SlideRecording({ id, script, recordings, change }: {
  id?: string; script: string; recordings: Asset[]; change: (id?: string) => void;
}) {
  const { store } = useApp();
  const task = useTask();
  const [recording, record] = useState(false);
  const [file, choose] = useState<File>();
  const [permission, setPermission] = useState(NO_CONSENT);
  const [library, browse] = useState(false);
  const current = recordings.find(asset => asset.id === id);
  const src = useUrl(current?.blob);
  const preview = useUrl(file);
  const close = () => {
    task.cancel();
    choose(undefined);
    setPermission(NO_CONSENT);
    browse(false);
    record(false);
  };
  const attach = () => task.run(async ({ signal }) => {
    const grant = consentFrom(permission);
    if (!file || !grant) return;
    await checkAudio(file);
    signal.throwIfAborted();
    const consent = await bindConsent(grant, file);
    signal.throwIfAborted();
    const asset = await store.addAsset({ kind: 'audio', name: file.name, blob: file });
    try {
      signal.throwIfAborted();
      await store.assets.put({ ...asset, consent });
      signal.throwIfAborted();
      change(asset.id);
      close();
    } catch (error) {
      await store.assets.remove(asset.id);
      throw error;
    }
  });
  return <div className="sl-recording">
    {id && <div>
      {src && <audio controls aria-label="Slide recording" src={src}/>}
      {current && <p>{current.name}</p>}
      <small>The recording sets the slide length. The narration text supplies captions.</small>
    </div>}
    <div className="sl-controls">
      <Button onClick={() => record(true)}>Record narration</Button>
      <label className="btn pg-file">Upload recording
        <input className="sr-only" type="file" accept="audio/*" onChange={e => {
          choose(e.target.files?.[0]);
          e.target.value = '';
        }}/>
      </label>
      {recordings.length > 0 && <Button onClick={() => browse(true)}>Saved recordings</Button>}
      {id && <Button onClick={() => change()}>Remove recording</Button>}
    </div>
    {library && <Modal open title="Choose a recording for this slide" onClose={close}>
      <div className="mg-list">
        {recordings.map(asset => <Button key={asset.id} disabled={task.busy} onClick={() => void task.run(async ({signal}) => {
          if (!hasConsent(asset)) throw Error('Review permission for this recording in Avatars.');
          await checkPermission(store, asset);
          signal.throwIfAborted();
          change(asset.id);
          close();
        })}>{asset.name}</Button>)}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
      </div>
    </Modal>}
    {recording && <Modal open title="Read this slide aloud" onClose={close}>
      <Suspense fallback={<p role="status">Opening the recorder…</p>}>
        <Recorder script={script} onUse={async blob => {
          choose(new File([blob], 'Slide narration.wav', { type: blob.type }));
          record(false);
        }}/>
      </Suspense>
    </Modal>}
    {file && <Modal open title="Use this recording" onClose={close}>
      <div className="pg-stack">
        <p>{file.name}</p>
        {preview && <audio controls aria-label="Check the recording" src={preview}/>}
        <p>This saves the recording in Media. A presenter can use it for animation in Studio.</p>
        <ConsentFields subject="voice" value={permission} onChange={setPermission}/>
        {task.error && <Notice tone="danger">{task.error}</Notice>}
        <Button variant="primary" disabled={!consentFrom(permission) || task.busy} onClick={() => void attach()}>
          {task.busy ? 'Checking and saving…' : 'Use this recording'}
        </Button>
      </div>
    </Modal>}
  </div>;
}
