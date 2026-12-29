import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useUrl } from '../../../modules/common/files.tsx';
import { useTask } from '../../common/use-task.ts';
import { reviewFootage, train, type TwinItem } from './client.ts';
import { TwinRecorder } from './recorder.tsx';

export function Enroll({ initialName, complete, configured }: {
  initialName: string; complete: (item: TwinItem) => void; configured: boolean;
}) {
  const [name, rename] = useState(initialName);
  const [take, choose] = useState<Awaited<ReturnType<typeof reviewFootage>>>();
  const [recording, record] = useState(false);
  const [watched, watch] = useState(false);
  const [reviewed, review] = useState(false);
  const [faceConsent, face] = useState(false);
  const [voiceConsent, voice] = useState(false);
  const [step, progress] = useState('');
  const task = useTask();
  const url = useUrl(take?.blob);

  function reset() {
    task.cancel();
    choose(undefined);
    record(false);
    face(false);
    voice(false);
    review(false);
    watch(false);
  }
  function read(blob: Blob) {
    reset();
    progress('Checking the recording on this device…');
    void task.run(() => reviewFootage(blob)).then(item => { if (item) choose(item); });
  }
  const ready = !!take && name.trim() && reviewed && watched && faceConsent && voiceConsent;
  function submit() {
    if (!ready || !configured || !confirm('Send this recording to your private storage and Tavus for face and voice training? Your accounts may be charged.')) return;
    void task.run(({signal}) => train(take, name.trim(), { faceConsent, voiceConsent, reviewed }, signal, progress))
      .then(item => { if (item) complete(item); });
  }

  return <section className="twin-card">
    <h2>{initialName ? 'Submit a new take' : 'Train from one recording'}</h2>
    <p>Record one adult who has agreed to create a digital twin of their face and voice. Keep the camera at eye level with both shoulders visible.</p>
    <p>Speak for 30 seconds, then sit quietly and look at the camera for another 30. Use one continuous shot.</p>
    <details>
      <summary>Example to read aloud</summary>
      <p>On Sunday mornings we open the greenhouse just as the sun reaches the back wall. The first job is to check the soil and water the seedlings. Then we pick the ripest tomatoes and sort them by color. My favorite moment is opening the doors to our neighbors. By the time the last basket leaves, we already have plans for next week.</p>
    </details>
    {!take && !task.busy && <>
      {!recording && <div className="pg-row">
        <label className="btn btn-primary">Choose a recording
          <input className="sr-only" type="file" accept="video/mp4,video/webm" onChange={e => {
            const file = e.target.files?.[0];
            if (file) read(file);
            e.currentTarget.value = '';
          }}/>
        </label>
        <Button onClick={() => record(true)}>Record here</Button>
      </div>}
      {recording && <>
        <TwinRecorder onTake={read}/>
        <Button variant="quiet" onClick={reset}>Back to file selection</Button>
      </>}
      <p className="small muted">Choose 1080p or higher. A desktop recording works best. MP4 or WebM up to 128 MB.</p>
    </>}
    {take && <>
      <video src={url} aria-label="Review recording" controls playsInline onEnded={() => watch(true)}/>
      <div className="pg-row">
        <span>{take.width} × {take.height} · {take.seconds.toFixed(1)} s</span>
        <a href={url} download={'training.' + (take.blob.type === 'video/mp4' ? 'mp4' : 'webm')}>Download recording</a>
        <Button disabled={task.busy} onClick={reset}>Reject and start again</Button>
      </div>
      <Field label="Performer name"><input className="input" maxLength={80} disabled={task.busy} value={name}
        onChange={e => { rename(e.target.value); review(false); face(false); voice(false); }}/></Field>
      <p>Play the recording through and check the person against the permission they gave you. This review is yours. The app does not verify identity.</p>
      <label className="pg-choice"><input type="checkbox" checked={reviewed} disabled={task.busy || !watched || !name.trim()}
        onChange={e => review(e.target.checked)}/>I checked the recording, name and permission. Only this performer appears and speaks.</label>
      <label className="pg-choice"><input type="checkbox" checked={faceConsent} disabled={task.busy}
        onChange={e => face(e.target.checked)}/>The performer agreed to face training and use of their likeness in this account.</label>
      <label className="pg-choice"><input type="checkbox" checked={voiceConsent} disabled={task.busy}
        onChange={e => voice(e.target.checked)}/>The performer also agreed to clone their voice for videos.</label>
      {configured ? <>
        <p>Training sends the recording to your private storage and Tavus. Storage and training fees may apply.</p>
        <Button variant="primary" disabled={!ready || task.busy} onClick={submit}>Start paid training</Button>
      </> : <p>Complete the account and storage setup above before training. Download your take first if you leave this page.</p>}
    </>}
    {task.busy && <div className="pg-row">
      <span role="status">{step}</span>
      <Button onClick={task.cancel}>{step.includes('Submitting') ? 'Stop waiting' : 'Cancel'}</Button>
    </div>}
    {task.error && <Notice tone="danger">{task.error} If you already submitted, check My twins before retrying.</Notice>}
  </section>;
}
