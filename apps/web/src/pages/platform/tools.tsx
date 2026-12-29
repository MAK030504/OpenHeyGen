import { people, publicPortrait, speakerFrames } from '../avatars/illustration.ts';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Aspect } from '@openheygen/contracts';
import { ArrowRight, ImagePlus, AudioLines } from 'lucide-react';
import { Recorder } from '../../editor/audio.tsx';
import { Button, Notice, Modal } from '@openheygen/ui-theme';
import { images, useRender, useUrl, type Media } from '../../modules/common/files.tsx';
import { useApp, useCollection } from '../../services.tsx';
import { ConsentFields, consentFrom, NO_CONSENT } from '../avatars/consent.tsx';
import { useTask } from '../common/use-task.ts';
import {
  dimensions,
  drawFrame,
  movements,
  renderQuick,
  editSources,
  recordingFrom,
  type Recording,
  type VideoOptions,
} from './quick-video.ts';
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
            <img src={'./showcase/' + picture + '.jpg'} alt="" />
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
function Preview({ options, position, seek }: {
  options: VideoOptions; position: number; seek: (fraction: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [error, fail] = useState('');
  const fraction = position;
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  const url = useUrl(options.recording?.file);
  useEffect(() => {
    let released = false,
      active: ImageBitmap | undefined;
    setBitmap(undefined);
    fail('');
    if (options.picture)
      void createImageBitmap(options.picture.blob)
        .then((pic) => {
          if (released) pic.close();
          else {
            active = pic;
            setBitmap(pic);
          }
        })
        .catch(() => { if (!released) fail('Could not preview the picture. Replace it and try again.'); });
    return () => {
      released = true;
      active?.close();
    };
  }, [options.picture]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || (options.picture && !bitmap)) return;
    const player = audio.current;
    let animation = 0;
    const draw = () => {
      const position = player ? player.currentTime / (options.recording?.buffer.duration || 1) : fraction;
      drawFrame(ctx, options, Math.min(1, position), bitmap);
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
  }, [options, bitmap, fraction, url]);
  return (
    <div className="ht-preview">
      {error && <Notice tone="danger">{error}</Notice>}
      <canvas ref={ref} {...dimensions(options.aspect)} aria-label="Video preview" />
      {url ? (
        <audio
          ref={audio}
          src={url}
          onLoadedMetadata={e => { if (Number.isFinite(e.currentTarget.duration)) e.currentTarget.currentTime = fraction * e.currentTarget.duration; }}
          onTimeUpdate={e => {
            const { currentTime, duration } = e.currentTarget;
            if (Number.isFinite(duration) && duration > 0) seek(currentTime / duration);
          }}
          controls
        />
      ) : (
        <label>
          {options.speaker ? 'Preview expressions' : 'Preview position'}
          <input
            type="range"
            min={0}
            max={1}
            step={options.speaker ? .2 : .01}
            value={fraction}
            onChange={(e) => seek(Number(e.target.value))}
          />
        </label>
      )}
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
  sound?: { file: Blob; name: string };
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
    job = useRender('Last export'),
    file = useVideoInput(picture => change({ picture }), images);
  const audio = useRef<HTMLInputElement>(null);
  const [mic, showMic] = useState(false);
  const [decoded, setDecoded] = useState<{ blob: Blob; value: Recording }>();
  const [audioError, audioFail] = useState('');
  const recording = sound && decoded?.blob === sound.file ? decoded.value : undefined;
  const attach = async (file: File, signal?: AbortSignal) => {
    const value = await recordingFrom(file);
    signal?.throwIfAborted();
    setDecoded({ blob: file, value });
    change({ sound: { file, name: file.name }, consent: NO_CONSENT, position: 0 });
  };
  // Only the original file is stored. Decoded samples belong to the active take.
  useEffect(() => {
    let live = true;
    audioFail('');
    if (sound && sound.file !== decoded?.blob) {
      const restored = new File([sound.file], sound.name, { type: sound.file.type });
      void recordingFrom(restored).then(value => {
        if (live) setDecoded({ blob: sound.file, value });
      }, () => { if (live) audioFail('Cannot open this recording. Replace it or remove it before exporting.'); });
    } else if (!sound) setDecoded(undefined);
    return () => { live = false; };
  }, [sound, decoded?.blob]);
  const options: VideoOptions = {
    aspect,
    motion,
    seconds,
    title,
    recording,
    waveform,
    consent: consentFrom(consent),
    picture,
    speaker,
  };
  const busy = job.busy || task.busy || draft.saving || !draft.ready;
  const ready = (!talking || (!!avatars && !!speaker)) && Boolean(audioFirst ? recording : picture) && (!sound || !!recording) && (!recording || options.consent) && !busy;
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
          if (item) void task.run(({ signal }) => attach(item, signal));
        }}
      />
      <button className={audioFirst && !recording ? 'hp-drop' : 'hg-btn-soft'} onClick={() => audio.current?.click()}>
        <AudioLines size={19} />
        {recording ? 'Replace audio' : 'Upload audio'}
      </button>
      <Button onClick={() => showMic(true)}>Record voiceover</Button>
      {!sound && <Example audio load={(blob, name) => attach(new File([blob], name, { type: blob.type }))}/>}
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
          <Button onClick={() => change({picture: undefined})}>Remove image</Button>
        ) : (
          <Button
            onClick={() =>
              void task.run(async ({ signal }) => {
                const res = await fetch('./showcase/hero-ocean.jpg', { signal });
                if (!res.ok) throw Error('The sample is unavailable.');
                const blob = await res.blob();
                signal.throwIfAborted();
                await file.load(blob, 'Deep ocean.jpg');
              })
            }
          >
            Try a sample image
          </Button>
        )}
      </div>
    </>
  );
  return (
    <>
      <section className="hp-split ht-split">
        <div>
          <Heading title={talking ? 'Talking Avatar' : audioFirst ? 'Make a clip from a recording' : 'Photo in motion'}>
            {talking ? 'Choose an illustrated presenter and add a voice. The mouth responds to the recording. Everything runs in your browser.'
              : audioFirst
              ? 'Turn a voiceover or podcast recording into a video with a waveform, cover image and title.'
              : 'Create a camera move across a still image. Add a title or use a recording to set the length.'}
          </Heading>
          {talking || picture || recording ? (
            <Preview options={options} position={position} seek={position => draft.replace(prev => ({ ...prev, position }))} />
          ) : (
            <img
              className="ht-cover"
              src={audioFirst ? './showcase/model-cinema.jpg' : './showcase/hero-ocean.jpg'}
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
              {!talking && !recording && (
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
                <ConsentFields value={consent} subject="voice" onChange={consent => change({ consent })} />
              </>
            )}
            <div className="ht-actions">
              {[false, true].map((mp4) => (
                <button
                  key={String(mp4)}
                  className={mp4 ? 'hg-btn-soft' : 'hg-btn-cyan'}
                  disabled={!ready}
                  onClick={() => void job.render((signal, tick) => renderQuick(options, mp4, signal, tick))}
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
              {talking ? 'Edit in Studio saves the presenter and recording locally. Generate with Still photo to play the voice animation in Studio.' : 'Studio opens the original image, title and recording for editing.'} Waveform and camera moves apply to direct exports. Try WebM if MP4 encoding is unavailable.
            </small>
          </fieldset>
          <DraftBar draft={draft} locked={job.busy || task.busy} />
          {task.error && <Notice tone="danger">{task.error}</Notice>}
          {job.status}
        </div>
      </section>
    </>
  );
}
