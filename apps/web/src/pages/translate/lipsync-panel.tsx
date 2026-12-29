import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { ModuleSetup, runModule } from '../../lib/local-module.tsx';
import { EditBar, OpenEdit, useEdits } from '../../modules/common/edits.tsx';
import { useFaceEdit } from '../../modules/common/face-edit.tsx';
import { Output, useFile, useUrl, type Media } from '../../modules/common/files.tsx';
import { usePortraitService } from '../avatars/portrait-service.tsx';
import { useTask } from '../common/use-task.ts';

const modes = {
  quick: 'Quick · 15 frames per second',
  detail: 'Detailed · 25 frames per second',
  paid: 'Online · fal account required',
};
type Mode = keyof typeof modes;
type Review = { fps: number; total: number; missed: number[]; review: number | null };
type Take = { blob: Blob; elapsed: number; frames?: Review; verdict?: string };
type Versions = Partial<Record<Mode, Take>>;
type Draft = { clip?: Media; audio?: File; mode: Mode; versions: Versions };
const draftId = 'translation.lipsync';

export default function LipSyncPanel({ media, dubbed }: { media?: Media; dubbed?: File }) {
  const edits = useEdits<Draft>({ clip: media, audio: dubbed, mode: 'quick', versions: {} });
  const { clip, audio, mode, versions } = edits.value;
  const original = useFile();
  const recording = useUrl(audio);
  const [time, seek] = useState(0);
  const [ready, setReady] = useState(false);
  const [useAllowed, allowUse] = useState(false);
  const [rights, setRights] = useState(false);
  const [status, report] = useState('');
  const local = useTask();
  const remote = useFaceEdit();
  const paid = mode === 'paid';
  const service = usePortraitService(paid);
  const busy = remote.busy || local.busy;

  useEffect(() => {
    if (original.media) {
      seek(0);
      edits.patch({ clip: original.media, versions: {} });
    }
  }, [original.media]);
  useEffect(() => {
    setRights(false);
    remote.reset();
    local.cancel();
  }, [clip, audio]);
  useEffect(() => {
    if (!remote.result || remote.elapsed === undefined) return;
    edits.patch({ versions: { ...versions, paid: { blob: remote.result, elapsed: remote.elapsed } } });
    remote.reset();
  }, [remote.result]);

  const example = () => local.run(async ({ signal }) => {
    report('Opening the postcard narration…');
    const response = await fetch(import.meta.env.BASE_URL + 'examples/postcard.mp4', { signal });
    if (!response.ok) throw Error('Could not open the example. Choose a recording from your device.');
    const file = new File([await response.blob()], 'Postcard narration.mp4', { type: 'video/mp4' });
    signal.throwIfAborted();
    edits.patch({ audio: file, versions: {} });
  });
  const submit = () => local.run(async ({ signal }) => {
    if (!clip || !audio || !rights || !useAllowed || paid) return;
    report('Preparing lip sync…');
    const start = performance.now();
    const result = await runModule('lipsync', { mode, rights }, {
      files: { video: clip.blob, audio }, signal, progress: report,
    });
    signal.throwIfAborted();
    if (!result.blob?.size || result.blob.type !== 'video/mp4') throw Error('No video received. Reconnect and try again.');
    const take = { blob: result.blob, elapsed: (performance.now() - start) / 1000, frames: result.meta as Review };
    edits.patch({ versions: { ...versions, [mode]: take } });
  });
  const limit = !paid && clip && (clip.seconds < 1 || clip.seconds > 30)
    ? 'Choose a video between 1 and 30 seconds for local lip sync.'
    : !paid && clip && audio && clip.blob.size + audio.size > 512 * 1024 ** 2
      ? 'Choose files under 512 MB combined.' : '';
  const allowed = paid ? service.ready : ready && useAllowed && rights;
  return <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'minmax(0,1fr)', overflowWrap: 'anywhere' }}>
    <p>Use a clip with one visible speaker and a recording or dubbed video. Your original stays unchanged.</p>
    <div className="pg-row">
      {original.input}
      <Button disabled={busy} onClick={original.choose}>{clip ? 'Replace original video' : 'Choose original video'}</Button>
      <Button disabled={busy} onClick={original.library}>Library</Button>
      {clip && <small>{clip.name} · {clip.seconds.toFixed(2)} s</small>}
    </div>
    <div className="pg-row">
      <label className="btn pg-file">
        {audio ? 'Replace recording' : 'Choose audio or dubbed video'}
        <input className="sr-only" type="file" disabled={busy} aria-label="Translated audio or dubbed video"
          accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,audio/aac,video/mp4,video/webm,video/quicktime"
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) edits.patch({ audio: file, versions: {} });
            e.target.value = '';
          }} />
      </label>
      <Button disabled={busy} onClick={() => void example()}>Use example narration</Button>
      {audio && <small>{audio.name}</small>}
    </div>
    {audio && <audio src={recording || undefined} controls aria-label="New recording" style={{ width: '100%', minWidth: 0 }} />}
    <label className="field">Lip sync
      <select className="input" disabled={busy} value={mode} onChange={e => {
        remote.reset();
        local.cancel();
        edits.patch({ mode: e.target.value as Mode });
      }}>
        <option value="quick">On this computer · {modes.quick}</option>
        <option value="detail">On this computer · {modes.detail}</option>
        <option value="paid">{modes.paid} · Paid</option>
      </select>
    </label>
    {paid ? <>
      <p className="small">
        We extract audio from dubbed videos in your browser. Video and audio together must fit within 11 MB.
        Confirm permission and charges before sending both to fal. Cancelling may still cost money.
      </p>
      {service.setup}
    </> : <>
      <p className="small">
        Use 1–30 seconds of video, up to 512 MB total. The result fits within 1280 × 720 or 720 × 1280.
        The new sound is trimmed or padded with silence. Run both speeds to compare the same words.
      </p>
      <div>
        <p className="small">Before commercial use, check permissions with the HDTF dataset owners.{' '}
          <a href="https://github.com/TMElyralab/MuseTalk#commercial-use-faq" target="_blank" rel="noreferrer">
            Read the model’s commercial use notice
          </a>
        </p>
        <label className="pg-check">
          <input type="checkbox" checked={useAllowed} disabled={busy} onChange={e => allowUse(e.target.checked)} />
          I can use this model for my project.
        </label>
      </div>
      <ModuleSetup id="lipsync" onReady={setReady} disabled={!useAllowed || busy} />
      <label className="pg-check">
        <input type="checkbox" checked={rights} disabled={!clip || !audio || busy} onChange={e => setRights(e.target.checked)} />
        I have permission from everyone in these files to change their appearance and use their voice.
      </label>
    </>}
    {limit && <Notice tone="warn">{limit}</Notice>}
    <div className="pg-row">
      <Button variant="primary" disabled={busy || !clip || !audio || !allowed || !!limit} onClick={() => {
        if (paid && clip && audio) void remote.run(clip, { kind: 'lipsync', audio });
        else void submit();
      }}>Match lip movements</Button>
      {local.busy && <><span role="status">{status}</span><Button onClick={local.cancel}>Cancel</Button></>}
      {local.error && <Notice tone="danger">{local.error}</Notice>}
      {remote.feedback}
    </div>
    <div className="pg-row">
      <EditBar id={draftId} data={{ ...edits.value, time }} edits={edits} disabled={busy}
        onChange={() => { local.cancel(); remote.reset(); }} />
      <OpenEdit<Draft & { time: number }> id={draftId} disabled={busy} load={saved => {
        if (!Object.hasOwn(modes, saved.mode) || !saved.versions || (saved.clip && !(saved.clip.blob instanceof Blob))
          || (saved.audio && !(saved.audio instanceof File))) throw Error('This lip sync draft is damaged.');
        edits.reset(saved);
        seek(saved.time);
      }} />
    </div>
    <small className="muted">Save before closing to keep both files and all versions in this browser. Closing stops a running edit.</small>
    {clip && <ReviewTakes clip={clip} versions={versions} time={time} seek={seek} disabled={busy}
      update={(key, verdict) => edits.patch({ versions: { ...versions, [key]: { ...versions[key]!, verdict } } })} />}
  </div>;
}

function ReviewTakes({ clip, versions, time, seek, disabled, update }: {
  clip: Media; versions: Versions; time: number; seek: (value: number) => void;
  disabled: boolean; update: (key: Mode, verdict: string) => void;
}) {
  const original = useUrl(clip.blob);
  const holder = useRef<HTMLElement>(null);
  const entries = Object.entries(versions) as [Mode, Take][];
  const move = (seconds: number, source?: HTMLVideoElement) => {
    seek(seconds);
    holder.current?.querySelectorAll('video').forEach(video => {
      if (video === source) return;
      video.pause();
      if (Number.isFinite(video.duration)) video.currentTime = Math.min(seconds, video.duration);
    });
  };
  return <section ref={holder} aria-label="Compare lip movements"
    onPlayCapture={e => {
      if (e.target instanceof HTMLVideoElement) move(e.target.currentTime, e.target);
    }}
    onTimeUpdateCapture={e => {
      if (e.target instanceof HTMLVideoElement && !e.target.paused) move(e.target.currentTime, e.target);
    }}
    onLoadedMetadataCapture={e => {
      if (e.target instanceof HTMLVideoElement) e.target.currentTime = Math.min(time, e.target.duration);
    }}>
    {entries.length > 0 && <>
      <h3>Compare timing</h3>
      <p className="small muted">Listen for closed lips on “m” and “p”. Check the jaw and mouth edges when the speaker turns.</p>
      <label className="field">Review at {time.toFixed(2)} s
        <input type="range" min={0} max={clip.seconds} step={0.01} value={time} onChange={e => move(+e.target.value)} />
      </label>
    </>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(230px,100%),1fr))', gap: 10 }}>
      <article className="mg-result" style={{ minWidth: 0, width: '100%' }}>
        <h3>Original</h3>
        <video controls playsInline src={original || undefined} />
      </article>
      {entries.map(([key, { blob, elapsed, frames, verdict }]) => <div key={key} style={{ minWidth: 0 }}>
        <Output blob={blob} title={'Lip sync · ' + modes[key].split(' · ')[0]} />
        <p className="small">{elapsed.toFixed(1)} s {frames ? 'total · ' + frames.fps + ' frames per second' : 'to provider result'}</p>
        {frames && <>
          {frames.review !== null &&
            <Button onClick={() => move(frames.review! / frames.fps)}>Inspect face angle</Button>}
          {frames.missed.length > 0 && <div>
            <p className="small">{frames.missed.length} of {frames.total} frames kept the original face. Check for side views or a hidden mouth.</p>
            <Button onClick={() => {
              const index = frames.missed.find(i => i / frames.fps > time + .001) ?? frames.missed[0]!;
              move(index / frames.fps);
            }}>Next unchanged frame</Button>
          </div>}
        </>}
        <label className="field">Your review · {modes[key].split(' · ')[0]}
          <select className="input" value={verdict ?? ''} disabled={disabled} onChange={e => update(key, e.target.value)}>
            <option value="">Unchecked</option>
            <option>Matches speech</option>
            <option>Timing looks off</option>
            <option>Side view needs work</option>
            <option>Mouth edges need work</option>
          </select>
        </label>
      </div>)}
    </div>
  </section>;
}
