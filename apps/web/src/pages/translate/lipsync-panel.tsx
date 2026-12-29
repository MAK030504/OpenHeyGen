import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ModuleSetup, runModule } from '../../lib/local-module.tsx';
import { EditBar, OpenEdit, useEdits } from '../../modules/common/edits.tsx';
import { useFaceEdit } from '../../modules/common/face-edit.tsx';
import { Output, useFile, useUrl, type Media } from '../../modules/common/files.tsx';
import { reviewReferences, watchReview, type Review as Permission, type SourceIds } from '../../modules/remix/grants.ts';
import { useApp } from '../../services.tsx';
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
type Saved = Draft & { time: number; sources?: SourceIds };
const draftId = 'translation.lipsync';

function validReview(value: Review) {
  const index = (i: number) => Number.isInteger(i) && i >= 0 && i < value.total;
  return [15, 25].includes(value.fps) && Number.isInteger(value.total)
    && value.total >= value.fps && value.total <= 30 * value.fps
    && Array.isArray(value.missed) && value.missed.every(index)
    && (value.review === null || index(value.review));
}

function fileLimit(clip: Media | undefined, audio: File | undefined, paid: boolean) {
  const mb = 1024 ** 2;
  if (!clip) return '';
  if (!paid) {
    if (clip.seconds < 1 || clip.seconds > 30) return 'Choose a video between 1 and 30 seconds for local lip sync.';
    if (audio && clip.blob.size + audio.size > 512 * mb) return 'Choose files under 512 MB combined.';
  } else {
    if (audio && audio.size > 32 * mb) return 'Choose a recording or dubbed video under 32 MB.';
    const recordingSize = audio && !audio.type.startsWith('video/') ? audio.size : 0;
    if (clip.blob.size + recordingSize > 11 * mb) return 'The clip and extracted audio must fit within 11 MB.';
  }
  return '';
}

export default function LipSyncPanel({ media, dubbed }: { media?: Media; dubbed?: File }) {
  const { store, toast } = useApp();
  const edits = useEdits<Draft>({ clip: media, audio: dubbed, mode: 'quick', versions: {} });
  const { clip, audio, mode, versions } = edits.value;
  const original = useFile();
  const recording = useUrl(audio);
  const [time, seek] = useState(0);
  const [ready, setReady] = useState(false);
  const [useAllowed, allowUse] = useState(false);
  const [permission, setPermission] = useState<Permission>();
  // Track the linked Studio records for each pair independently, including across undo.
  const [links] = useState(() => new WeakMap<File, WeakMap<Blob, SourceIds>>());
  const linksFor = (recording: File) => {
    let sources = links.get(recording);
    if (!sources) {
      sources = new WeakMap<Blob, SourceIds>();
      links.set(recording, sources);
    }
    return sources;
  };
  const [status, report] = useState('');
  const local = useTask();
  const remote = useFaceEdit();
  const paid = mode === 'paid';
  const service = usePortraitService(paid);
  const busy = remote.busy || local.busy;

  const withdraw = () => {
    setPermission(undefined);
    remote.reset();
    local.cancel();
  };
  useLayoutEffect(() => {
    if (original.media) {
      seek(0);
      edits.patch({ clip: original.media, versions: {} });
      original.reset();
    }
  }, [original.media]);
  // A draft or undo step restores the files, never the permission to use them.
  useLayoutEffect(() => { withdraw(); }, [clip, audio]);
  useLayoutEffect(() => { if (paid) setReady(false); }, [paid]);
  useLayoutEffect(() => {
    if (!permission) return;
    return watchReview(store, permission, () => {
      withdraw();
      toast('Permission changed. Review the presenter and recording in Avatars before continuing.');
    });
  }, [store, permission]);
  useEffect(() => {
    if (local.busy || local.error || !permission || !remote.result || remote.elapsed === undefined) return;
    edits.patch({ versions: { ...versions, paid: { blob: remote.result, elapsed: remote.elapsed } } });
    remote.reset();
  }, [local.busy, local.error, permission, remote.result]);

  const example = () => local.run(async ({ signal }) => {
    report('Opening the postcard narration…');
    const response = await fetch(import.meta.env.BASE_URL + 'examples/postcard.mp4', { signal });
    if (!response.ok) throw Error('Could not open the example. Choose a recording from your device.');
    const file = new File([await response.blob()], 'Postcard narration.mp4', { type: 'video/mp4' });
    signal.throwIfAborted();
    edits.patch({ audio: file, versions: {} });
  });
  const review = async (signal: AbortSignal, share = false) => {
    if (!clip || !audio) throw Error('Choose a clip and recording first.');
    report('Checking permissions for both files…');
    const checked = await reviewReferences(store, [], clip, signal, { recording: audio, share, sources: linksFor(audio) });
    signal.throwIfAborted();
    setPermission(checked);
    return checked;
  };
  const submit = () => local.run(async ({ signal }) => {
    if (!clip || !audio || !permission || (!paid && !useAllowed)) return;
    const checked = paid ? await review(signal, true) : permission;
    const verify = async () => {
      signal.throwIfAborted();
      try { await checked.verify(); }
      catch (error) {
        if (!signal.aborted) { setPermission(undefined); remote.reset(); }
        throw error;
      }
      signal.throwIfAborted();
    };
    if (paid) {
      await remote.run(clip, { kind: 'lipsync', audio }, verify);
      await verify();
      return;
    }
    await verify();
    report('Preparing lip sync…');
    const start = performance.now();
    const result = await runModule('lipsync', { mode, rights: true }, {
      files: { video: clip.blob, audio }, signal, progress: report,
    });
    const elapsed = (performance.now() - start) / 1000;
    await verify();
    if (!result.blob?.size || result.blob.type !== 'video/mp4') throw Error('No video received. Reconnect and try again.');
    const frames = result.meta as Review | undefined;
    if (!frames || !validReview(frames)) throw Error('The frame review is incomplete. Update the local runner and try again.');
    const take = { blob: result.blob, elapsed, frames };
    edits.patch({ versions: { ...versions, [mode]: take } });
  });
  const limit = fileLimit(clip, audio, paid);
  const allowed = !!permission && (paid ? service.ready && remote.ready : ready && useAllowed);
  return <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'minmax(0,1fr)', overflowWrap: 'anywhere' }}>
    <p>Use a clip with one visible speaker and a recording or dubbed video. Your original stays unchanged.</p>
    <div className="pg-row">
      {original.input}
      <Button disabled={busy} onClick={original.choose}>{clip ? 'Replace original video' : 'Choose original video'}</Button>
      <Button disabled={busy} onClick={original.library}>Library</Button>
      {media && clip?.blob !== media.blob && <Button disabled={busy} onClick={() => {
        seek(0);
        edits.patch({ clip: media, versions: {} });
      }}>Use translation source</Button>}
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
        Choose a dub up to 32 MB. We extract its sound in your browser. The original clip and new audio must fit within 11 MB.
        Confirm permission and charges before sending both to fal. Cancelling may still cost money.
      </p>
      {service.setup}
      {!remote.ready && <a href="#/settings?stage=image&advanced=1">Connect fal for paid lip sync</a>}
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
    </>}
    <label className="pg-check">
      <input type="checkbox" checked={!!permission} disabled={!clip || !audio || (busy && !permission)}
        onChange={e => {
          if (e.target.checked) void local.run(({ signal }) => review(signal));
          else withdraw();
        }} />
      I have permission from everyone in these files to change their appearance and use their voice.
    </label>
    {!permission && Object.keys(versions).length > 0 &&
      <small>Confirm permission again to review saved versions. This won’t run a model or send your files.</small>}
    {permission && <small>Uncheck to stop the edit and hide the results. Previously shared or downloaded copies cannot be recalled.</small>}
    {limit && <Notice tone="warn">{limit}</Notice>}
    <div className="pg-row">
      <Button variant="primary" disabled={busy || !clip || !audio || !allowed || !!limit}
        onClick={() => void submit()}>Match lip movements</Button>
      {local.busy && !remote.busy && <><span role="status">{status}</span>
        <Button onClick={() => { local.cancel(); remote.reset(); }}>Cancel</Button></>}
      {local.error && <Notice tone="danger">{local.error}</Notice>}
      {permission && (remote.busy || (!local.busy && !local.error)) && remote.feedback}
    </div>
    <div className="pg-row">
      <EditBar id={draftId} data={{ ...edits.value, time, sources: clip && audio && links.get(audio)?.get(clip.blob) }}
        edits={edits} disabled={busy}
        onChange={() => { local.cancel(); remote.reset(); }} />
      <OpenEdit<Saved> id={draftId} disabled={busy} load={({ clip, audio, mode, versions, time, sources }) => {
        if (!Object.hasOwn(modes, mode) || !versions || !Number.isFinite(time)
          || (clip && (!(clip.blob instanceof Blob) || !clip.video || !Number.isFinite(clip.seconds) || clip.seconds <= 0))
          || (audio && !(audio instanceof File)) || (sources && (!Array.isArray(sources.avatars) || !Array.isArray(sources.recordings)))
          || Object.entries(versions).some(([name, take]) => !clip || !audio || !Object.hasOwn(modes, name)
            || !(take.blob instanceof Blob) || !take.blob.type.startsWith('video/') || !take.blob.size
            || !Number.isFinite(take.elapsed) || (take.frames && !validReview(take.frames)))) throw Error('This lip sync draft is damaged.');
        if (clip && audio && sources) linksFor(audio).set(clip.blob, sources);
        withdraw();
        edits.reset({ clip, audio, mode, versions });
        seek(Math.max(0, Math.min(time, clip?.seconds ?? 0)));
      }} />
    </div>
    <small className="muted">Save before closing to keep both files and all versions in this browser. Closing stops a running edit.</small>
    {clip && <ReviewTakes clip={clip} versions={permission ? versions : {}} time={time} seek={seek} disabled={busy}
      update={(key, verdict) => edits.patch({ versions: { ...versions, [key]: { ...versions[key]!, verdict } } })} />}
  </div>;
}

function ReviewTakes({ clip, versions, time, seek, disabled, update }: {
  clip: Media; versions: Versions; time: number; seek: (value: number) => void;
  disabled: boolean; update: (key: Mode, verdict: string) => void;
}) {
  const original = useUrl(clip.blob);
  const holder = useRef<HTMLElement>(null);
  const following = useRef(new WeakSet<HTMLVideoElement>());
  const entries = Object.entries(versions) as [Mode, Take][];
  const align = (video: HTMLVideoElement, seconds: number) => {
    if (!Number.isFinite(video.duration)) return;
    const at = Math.min(seconds, video.duration);
    if (Math.abs(video.currentTime - at) < 0.0001) return;
    following.current.add(video);
    video.currentTime = at;
  };
  const move = (seconds: number, source?: HTMLVideoElement) => {
    const at = Math.min(seconds, clip.seconds);
    seek(at);
    holder.current?.querySelectorAll('video').forEach(video => {
      if (video === source) return;
      video.pause();
      align(video, at);
    });
  };
  return <section ref={holder} aria-label="Compare lip movements"
    onPlayCapture={e => {
      if (e.target instanceof HTMLVideoElement) move(e.target.currentTime, e.target);
    }}
    onTimeUpdateCapture={e => {
      if (e.target instanceof HTMLVideoElement && !e.target.paused) move(e.target.currentTime, e.target);
    }}
    onSeekedCapture={e => {
      const video = e.target;
      if (video instanceof HTMLVideoElement && !following.current.delete(video) && video.paused) move(video.currentTime, video);
    }}
    onLoadedMetadataCapture={e => {
      if (e.target instanceof HTMLVideoElement) align(e.target, time);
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
          <FrameStep frames={frames} time={time} move={move} />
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

function FrameStep({ frames, time, move }: { frames: Review; time: number; move: (seconds: number) => void }) {
  const { total, fps } = frames;
  const index = Math.min(total - 1, Math.floor(time * fps + 0.0001));
  return <div className="pg-row">
    <Button disabled={index === 0} onClick={() => move((index - 1) / fps)}>Previous frame</Button>
    <small>{index + 1} of {total}</small>
    <Button disabled={index === total - 1} onClick={() => move((index + 1) / fps)}>Next frame</Button>
  </div>;
}
