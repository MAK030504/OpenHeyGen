import { people, publicPortrait, speakerFrames } from '../avatars/illustration.ts';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Aspect } from '@openheygen/contracts';
import { ArrowRight, ImagePlus, AudioLines, Pause, Play } from 'lucide-react';
import { Recorder } from '../../editor/audio.tsx';
import { Button, Notice, Modal } from '@openheygen/ui-theme';
import { images, useUrl, type Media } from '../../modules/common/files.tsx';
import { useApp, useCollection } from '../../services.tsx';
import { go } from '../../router.ts';
import { ConsentFields, consentFrom, NO_CONSENT } from '../avatars/consent.tsx';
import { useTask } from '../common/use-task.ts';
import { cleanPicture } from '../common/photo.ts';
import {
  dimensions,
  drawFrame,
  movements,
  renderQuick,
  editSources,
  recordingFrom,
  checkAudioSource,
  checkClipSources,
  checkPictureSource,
  type AudioSource,
  type Recording,
  type VideoOptions,
} from './quick-video.ts';
import { ClipResult } from './clip-result.tsx';
import { RecordingLibrary } from './recording-library.tsx';
import { readExamplePhoto } from '../creative/local-video-result.tsx';
import { hasConsent } from '@openheygen/studio-core';
import { DraftBar, Example, useVideoInput } from '../../modules/common/media-draft.tsx';
import { useToolDraft } from '../common/tool-draft.ts';
import { categories, findTools } from './tool-directory.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import './tools.css';

export function Tools() {
  const { draft: { query, category }, patch } = useTabDraft<{query: string; category: typeof categories[number]}>(
    'tools', { query: '', category: 'All' }, d => categories.includes(d.category),
  );
  const filtered = findTools(query, category);
  return (
    <section className="ht-directory">
      <h1>Video tools</h1>
      <p>Turn a script, photo or recording into a video, then edit and export it here.</p>
      <input
        aria-label="Search video tools"
        type="search"
        placeholder="Search video tools"
        value={query}
        onChange={(e) => patch({ query: e.target.value })}
      />
      <nav aria-label="Filter video tools" className="hp-tabs">
        {categories.map(c => <button key={c} aria-pressed={category === c} onClick={() => patch({ category: c })}>{c}</button>)}
      </nav>
      <div>
        {filtered.map(({name, href, picture, description}) => (
          <a key={href} href={href}>
            <img src={'./showcase/' + picture + '.avif'} alt="" />
            <h2>
              {name} <ArrowRight size={21} />
            </h2>
            <p>{description}</p>
          </a>
        ))}
      </div>
      {!filtered.length && (
        <p>
          No matching tools. <Button onClick={() => patch({query: '', category: 'All'})}>Clear search</Button>
        </p>
      )}
    </section>
  );
}
export function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="hp-copy">
      <nav aria-label="Breadcrumb">
        <a href="#/">Home</a>
        <ArrowRight size={14} />
        <a href="#/tool">Tools</a>
        <ArrowRight size={14} />
        {title}
      </nav>
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}
export function AspectSelect({ value, onChange }: { value: Aspect; onChange: (a: Aspect) => void }) {
  return (
    <label>
      Format
      <select value={value} onChange={(e) => onChange(e.target.value as Aspect)}>
        <option value="16:9">16:9 Wide</option>
        <option value="9:16">9:16 Tall</option>
        <option value="1:1">1:1 Square</option>
      </select>
    </label>
  );
}
function audioPosition(player: HTMLAudioElement | null, fallback: number) {
  return player && Number.isFinite(player.duration) && player.duration > 0
    ? Math.min(1, player.currentTime / player.duration) : fallback;
}
function CameraPlayback({ seconds, position, seek, paused }: {
  seconds: number; position: number; seek: (fraction: number) => void; paused: boolean;
}) {
  const [playing, play] = useState(false);
  const startPosition = useEffectEvent(() => position >= 1 ? 0 : position);
  const advance = useEffectEvent(seek);
  useEffect(() => {
    if (!playing) return;
    if (paused) { play(false); return; }
    const length = seconds * 1000;
    const start = performance.now() - startPosition() * length;
    let frame = 0;
    let last = -1;
    function tick(now: number) {
      const fraction = Math.min(1, Math.max(0, (now - start) / length));
      // Match the frame cadence of the browser exporter.
      const index = Math.floor(fraction * seconds * 24);
      if (index !== last || fraction === 1) advance(fraction);
      last = index;
      if (fraction < 1) frame = requestAnimationFrame(tick);
      else play(false);
    }
    frame = requestAnimationFrame(tick);
    const hide = () => { if (document.hidden) play(false); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [playing, paused, seconds]);
  return <div className="ht-transport" role="group" aria-label="Playback controls">
    <Button disabled={paused} aria-label={playing ? 'Pause preview' : 'Play preview'} onClick={() => play(!playing)}>
      {playing ? <Pause size={16}/> : <Play size={16}/>}
    </Button>
    <input type="range" aria-label="Preview position" min={0} max={1} step={.001} value={position}
      aria-valuetext={(position * seconds).toFixed(1) + ' seconds'} disabled={paused}
      onChange={e => { play(false); seek(Number(e.target.value)); }} />
    <span>{(position * seconds).toFixed(1)} / {seconds}s</span>
  </div>;
}
function Preview({ options, position, seek, paused, audio, revision }: {
  options: VideoOptions; position: number; seek: (fraction: number) => void; paused: boolean;
  audio: RefObject<HTMLAudioElement | null>; revision: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, fail] = useState('');
  const [failedAudio, audioFail] = useState('');
  const [loaded, setLoaded] = useState<{ blob: Blob; image: ImageBitmap }>();
  const picture = options.picture?.blob;
  const bitmap = loaded && loaded.blob === picture ? loaded.image : undefined;
  const url = useUrl(options.recording?.file);
  useEffect(() => { if (paused) audio.current?.pause(); }, [paused, audio]);
  useEffect(() => {
    let released = false,
      active: ImageBitmap | undefined;
    setLoaded(undefined);
    fail('');
    if (picture)
      void createImageBitmap(picture)
        .then((pic) => {
          if (released) pic.close();
          else {
            active = pic;
            setLoaded({ blob: picture, image: pic });
          }
        })
        .catch(() => { if (!released) fail('Could not preview the picture. Replace it and try again.'); });
    return () => {
      released = true;
      active?.close();
    };
  }, [picture]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    if (picture && !bitmap) {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      return;
    }
    const player = audio.current;
    let animation = 0;
    const draw = () => {
      drawFrame(ctx, options, audioPosition(player, position), bitmap);
    };
    const update = () => {
      cancelAnimationFrame(animation);
      draw();
      if (player && !player.paused && !player.ended) animation = requestAnimationFrame(update);
    };
    update();
    const events = ['play', 'pause', 'seeked', 'ended', 'loadeddata'];
    events.forEach(event => player?.addEventListener(event, update));
    return () => {
      cancelAnimationFrame(animation);
      events.forEach(event => player?.removeEventListener(event, update));
    };
  }, [options, bitmap, position, url, picture, audio, revision]);
  return (
    <div className="ht-preview">
      {error && <Notice tone="danger">{error}</Notice>}
      {url && failedAudio === url && <Notice tone="danger">Cannot preview this recording. Try a WAV or MP3 file.</Notice>}
      <canvas ref={ref} {...dimensions(options.aspect)} aria-label="Video preview" />
      {url ? (
        <audio
          key={revision}
          ref={audio}
          src={url}
          inert={paused}
          onLoadedMetadata={e => { if (Number.isFinite(e.currentTarget.duration)) e.currentTarget.currentTime = position * e.currentTarget.duration; }}
          onError={() => audioFail(url)}
          onTimeUpdate={e => { if (audio.current === e.currentTarget) seek(audioPosition(e.currentTarget, position)); }}
          controls
        />
      ) : !options.recording && !options.speaker && picture ? (
        <CameraPlayback key={revision} seconds={options.seconds} position={position} seek={seek} paused={paused || !bitmap} />
      ) : !options.recording ? (
        <label>
          {options.speaker ? 'Preview expressions' : 'Preview position'}
          <input
            type="range"
            min={0}
            max={1}
            step={options.speaker ? .2 : .01}
            value={position}
            onChange={(e) => seek(Number(e.target.value))}
          />
        </label>
      ) : null}
    </div>
  );
}

interface ClipDraft {
  presenter: string;
  expression: 'gentle' | 'lively';
  title: string;
  aspect: Aspect;
  seconds: number;
  position: number;
  motion: string;
  waveform: boolean;
  consent: typeof NO_CONSENT;
  script: string;
  picture?: Media;
  motionAssetId?: string;
  sound?: { file: Blob; name: string; source?: AudioSource };
}

export function MediaTool({ audioFirst, talking = false }: { audioFirst: boolean; talking?: boolean }) {
  const draft = useToolDraft<ClipDraft>(talking ? 'speaker-clip' : audioFirst ? 'audio-clip' : 'photo-clip', {
    presenter: 'Sage', expression: 'lively', title: '', aspect: '16:9', seconds: 5, position: 0,
    motion: audioFirst ? 'Still' : 'Push in', waveform: !talking, consent: NO_CONSENT, script: '',
  });
  const { presenter, expression, picture, title, aspect, seconds, position, motion, waveform, consent, script, sound } = draft.value;
  const change = (patch: Partial<ClipDraft>) => draft.set(prev => ({ ...prev, ...patch }));
  const [loaded, setLoaded] = useState<VideoOptions['speaker']>();
  const [failure, fail] = useState('');
  const portraits = useMemo(() => talking ? people.map(name => ({ name, src: publicPortrait(name, 0) })) : [], [talking]);
  useEffect(() => {
    if (!talking) return;
    let active = true;
    fail('');
    void speakerFrames(presenter).then(frames => {
      if (active) setLoaded({ name: presenter, frames, motion: 'lively' });
    }, () => { if (active) fail('Could not draw this presenter. Choose another illustration.'); });
    return () => { active = false; };
  }, [presenter, talking]);
  const avatars = useCollection('avatars');
  const blocked = talking && avatars?.some(a => a.id === 'illustrated-' + presenter && !hasConsent(a));
  const speaker = talking && !blocked && loaded?.name === presenter ? { ...loaded, motion: expression } : undefined;
  const { store } = useApp(),
    task = useTask(),
    job = useTask(),
    file = useVideoInput(picture => change({ picture, motionAssetId: undefined }), images);
  const audio = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [revision, restartPlayback] = useState(0);
  // A checkpoint can have a different playhead even when its sound file is unchanged.
  const restore = (action: () => void) => {
    player.current?.pause();
    restartPlayback(n => n + 1);
    action();
  };
  const snapshot = () => {
    player.current?.pause();
    return { ...draft.value, position: audioPosition(player.current, position) };
  };
  const [mic, showMic] = useState(false);
  const [library, showLibrary] = useState(false);
  const [exported, setExported] = useState<Media & { id: string; hasAudio: boolean }>();
  const [progress, report] = useState<number>();
  useEffect(() => { setExported(undefined); }, [sound, picture, aspect, seconds, title, motion, waveform, presenter, expression, consent]);
  const [decoded, setDecoded] = useState<{ blob: Blob; value: Recording }>();
  const [audioError, audioFail] = useState('');
  const recording = sound && decoded?.blob === sound.file ? decoded.value : undefined;
  const attach = async (file: File, signal?: AbortSignal, source?: AudioSource) => {
    const value = await recordingFrom(file);
    signal?.throwIfAborted();
    setDecoded({ blob: file, value });
    change({ sound: { file, name: file.name, source }, consent: NO_CONSENT, position: 0 });
  };
  // Only the original file is stored. Decoded samples belong to the active take.
  useEffect(() => {
    let live = true;
    audioFail('');
    if (sound && sound.file !== decoded?.blob) {
      const restored = new File([sound.file], sound.name, { type: sound.file.type });
      const verify = sound.source ? checkAudioSource(store, sound.source) : Promise.resolve();
      void verify.then(() => live ? recordingFrom(restored) : undefined).then(value => {
        if (live && value) setDecoded({ blob: sound.file, value });
      }, error => { if (live) audioFail(error instanceof Error ? error.message :
        'Cannot open this recording. Replace it or remove it before exporting.'); });
    } else if (!sound) setDecoded(undefined);
    return () => { live = false; };
  }, [sound, decoded?.blob, store]);
  const options: VideoOptions = {
    aspect,
    motion,
    seconds,
    title,
    recording,
    audioSource: sound?.source,
    waveform,
    consent: sound?.source?.consent ?? consentFrom(consent),
    picture,
    speaker,
  };
  const busy = job.busy || task.busy || draft.saving || !draft.ready;
  const ready = (!talking || (!!avatars && !!speaker)) && Boolean(audioFirst ? recording : picture) && (!sound || !!recording) && (!recording || options.consent) && !busy;
  const render = (mp4: boolean) => job.run(async ({signal}) => {
    report(undefined);
    await checkClipSources(store, options);
    const blob = await renderQuick(options, mp4, signal, report);
    await checkClipSources(store, options);
    signal.throwIfAborted();
    setExported({
      id: crypto.randomUUID(), blob, video: true, hasAudio: !!recording, ...dimensions(aspect),
      seconds: recording?.buffer.duration ?? seconds,
      name: title.trim() || (audioFirst ? sound?.name : picture?.name)?.replace(/\.[^.]+$/, '') || 'Video',
    });
  });
  const chooseAudio = (file?: File) => {
    if (!busy && file) void task.run(({ signal }) => attach(file, signal));
  };
  const continueWithModel = () => task.run(async ({ signal }) => {
    if (!picture) return;
    const copy = snapshot();
    let id = picture.assetId ?? copy.motionAssetId;
    if (id && !picture.assetId && !await store.assets.get(id)) id = undefined;
    if (id) {
      await checkPictureSource(store, id);
    } else {
      const blob = await cleanPicture(picture.blob);
      signal.throwIfAborted();
      id = (await store.addAsset({ kind: 'image', name: picture.name, blob })).id;
    }
    signal.throwIfAborted();
    if (await draft.save({ ...copy, motionAssetId: id })) {
      signal.throwIfAborted();
      const query = new URLSearchParams({motion: 'generated', picture: id, aspect});
      if (!sound) query.set('seconds', String(seconds));
      go('tool/image-to-video?' + query);
    }
  });
  const audioPicker = (
    <>
      <input
        hidden
        ref={audio}
        aria-label="Voice recording"
        type="file"
        accept="audio/*"
        onChange={(e) => {
          const item = e.target.files?.[0];
          e.target.value = '';
          chooseAudio(item);
        }}
      />
      <button className={audioFirst && !recording ? 'hp-drop' : 'hg-btn-soft'} onClick={() => audio.current?.click()}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); chooseAudio(e.dataTransfer.files[0]); }}>
        <AudioLines size={19} />
        {recording ? 'Replace audio' : 'Upload audio'}
      </button>
      <div className="ht-actions">
        <Button onClick={() => showMic(true)}>Record voiceover</Button>
        <Button onClick={() => showLibrary(true)}>Saved recordings</Button>
        {!sound && <Example audio load={(blob, name) => task.run(({signal}) =>
          attach(new File([blob], name, { type: blob.type }), signal))}/>}
      </div>
      {library && <RecordingLibrary choose={attach} close={() => showLibrary(false)}/>}
      {audioError && <Notice tone="danger">{audioError}</Notice>}
      {sound && !recording && (audioError
        ? <Button onClick={() => change({sound: undefined, consent: NO_CONSENT, position: 0})}>Remove audio</Button>
        : <small role="status">Opening recording…</small>)}
      {mic && (
        <Modal open title="Record voiceover" onClose={() => showMic(false)}>
          <div className="ht-recorder">
            <label>
              Reading script (optional)
              <textarea className="input" rows={3} value={script} onChange={(e) => change({ script: e.target.value })} />
            </label>
            <Recorder
              script=""
              local
              onUse={async (blob) => {
                await attach(new File([blob], 'Voiceover.wav', { type: 'audio/wav' }));
                showMic(false);
              }}
            />
          </div>
        </Modal>
      )}
      {recording && (
        <div className="ht-actions">
          <small>
            {recording.file.name} · {recording.buffer.duration.toFixed(1)}s
          </small>
          <Button
            onClick={() => {
              change({ sound: undefined, consent: NO_CONSENT, position: 0 });
            }}
          >
            Remove audio
          </Button>
        </div>
      )}
    </>
  );
  const picturePicker = (
    <>
      {file.input}
      <button className={!audioFirst && !picture ? 'hp-drop' : 'hg-btn-soft'} {...file.drop} onClick={file.choose}>
        <ImagePlus size={19} />
        {picture ? 'Replace image' : 'Upload image'}
      </button>
      <div className="ht-actions">
        <Button onClick={file.library}>Media library</Button>
        {picture ? (
          <Button onClick={() => change({picture: undefined, motionAssetId: undefined})}>Remove image</Button>
        ) : (
          <Button
            onClick={() =>
              void task.run(async ({ signal }) => {
                const blob = await readExamplePhoto(signal);
                signal.throwIfAborted();
                await file.load(blob, 'Deep ocean.jpg');
              })
            }
          >
            Try a sample image
          </Button>
        )}
      </div>
      {picture && !audioFirst && <div className="ht-motion-link">
        <Button onClick={() => void continueWithModel()}>Save draft and try generated motion</Button>
        <small>Saves the photo in Media. The model makes a silent clip. Your title and recording stay in this draft.</small>
      </div>}
    </>
  );
  return (
    <>
      <section className="hp-split ht-split ht-quick">
        <div>
          <Heading title={talking ? 'Talking Avatar' : audioFirst ? 'Make a clip from a recording' : 'Photo in motion'}>
            {talking ? 'Choose an illustrated presenter and add a voice. The mouth responds to the recording. Everything runs in your browser.'
              : audioFirst
              ? 'Turn a voiceover or podcast recording into a video with a waveform, cover image and title.'
              : 'Create a camera move across a still image. Add a title or use a recording to set the length.'}
          </Heading>
          {talking && <p className="small">
            <a className="link-out" href="#/avatar">Animate your own portrait in Studio</a> with InfiniteTalk on a compatible computer or a service with your own key.
          </p>}
          {talking || picture || recording ? (
            <Preview options={options} position={position} paused={busy || mic || library} audio={player} revision={revision}
              seek={position => draft.replace(prev => Math.abs(prev.position - position) < .000001 ? prev : { ...prev, position })} />
          ) : (
            <img
              className="ht-cover"
              src={audioFirst ? './showcase/model-cinema.avif' : './showcase/hero-ocean.avif'}
              alt=""
            />
          )}
          {talking && <>
            <div className="ht-presenters" role="group" aria-label="Illustrated presenters">
              {portraits.map(({ name, src }) => <button key={name} type="button" disabled={busy}
                aria-pressed={name === presenter} onClick={() => change({ presenter: name })}>
                <img alt="" src={src}/>{name}
              </button>)}
            </div>
            <small>Avataaars by Pablo Stanley via DiceBear. The mouth follows sound levels, without recognizing words.</small>
            {blocked && <Notice tone="danger">Permission for this saved presenter was withdrawn. Choose another presenter or <a href="#/platform/permissions">review permission in Portrait permissions</a>.</Notice>}
            {failure && <Notice tone="danger">{failure}</Notice>}
          </>}
        </div>
        <div className="hp-box ht-card">
          <fieldset disabled={busy}>
            <h2>{audioFirst ? 'Add your voiceover' : 'Choose a start frame'}</h2>
            {audioFirst ? audioPicker : picturePicker}
            {talking ? <details><summary>Customize background</summary>{picturePicker}</details> : audioFirst ? picturePicker : audioPicker}
            <small>JPG, PNG or WebP up to 20 MB. Audio up to 50 MB and ten minutes.</small>
            <label>
              On-screen title
              <input
                type="text"
                placeholder="Optional"
                maxLength={75}
                value={title}
                onChange={(e) => change({ title: e.target.value })}
              />
            </label>
            <div className="ht-pair">
              <AspectSelect value={aspect} onChange={aspect => change({ aspect })} />
              {talking && <label>Voice animation
                <select value={expression} onChange={e => change({ expression: e.target.value as 'gentle' | 'lively' })}>
                  <option value="gentle">Gentle</option><option value="lively">Lively</option>
                </select>
              </label>}
              {picture && (
                <label>
                  Camera
                  <select value={motion} onChange={(e) => change({ motion: e.target.value })}>
                    {movements.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              )}
              {!audioFirst && !sound && (
                <label>
                  Length
                  <select value={seconds} onChange={(e) => change({ seconds: Number(e.target.value) })}>
                    {[3, 5, 10, 15, 30].map((n) => (
                      <option value={n} key={n}>
                        {n}s
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {recording && (
              <>
                <label className="pg-choice">
                  <input type="checkbox" checked={waveform} onChange={(e) => change({ waveform: e.target.checked })} />
                  Show waveform
                </label>
                {sound?.source?.consent ? <small>Using the permission saved with this recording.</small> :
                  <ConsentFields value={consent} subject="voice" onChange={consent => change({ consent })} />}
              </>
            )}
            <div className="ht-actions">
              {[false, true].map((mp4) => (
                <button
                  key={String(mp4)}
                  className={mp4 ? 'hg-btn-soft' : 'hg-btn-cyan'}
                  disabled={!ready}
                  onClick={() => void render(mp4)}
                >
                  Export {mp4 ? 'MP4' : 'WebM'}
                </button>
              ))}
              <Button
                disabled={!ready}
                onClick={() => void task.run(({ signal }) => editSources(store, options, signal))}
              >
                Edit in Studio
              </Button>
            </div>
            <small>
              {talking ? 'Edit in Studio saves the presenter and recording locally. Generate with Still photo to play the voice animation in Studio. To keep background motion, open the exported clip in Studio.' : 'Edit in Studio keeps the original media, camera moves and title editable.'}
              {recording && waveform && ' To keep the waveform, open the exported clip in Studio.'} Try WebM if MP4 is unavailable.
            </small>
          </fieldset>
          <DraftBar draft={{...draft, undo: () => restore(draft.undo), redo: () => restore(draft.redo)}}
            locked={job.busy || task.busy} snapshot={snapshot} />
          {task.error && <Notice tone="danger">{task.error}</Notice>}
          {job.busy && <div className="ht-actions">
            <progress aria-label="Exporting video" max={1} value={progress}/>
            <Button onClick={job.cancel}>Cancel</Button>
          </div>}
          {job.error && <Notice tone="danger">{job.error}</Notice>}
          {exported && <ClipResult key={exported.id} result={exported} busy={busy} exported/>}
        </div>
      </section>
    </>
  );
}
