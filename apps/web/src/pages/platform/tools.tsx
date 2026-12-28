import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Aspect } from '@openheygen/contracts';
import { ArrowRight, ImagePlus, AudioLines, FileText } from 'lucide-react';
import { Recorder } from '../../editor/audio.tsx';
import { Button, Notice, Modal } from '@openheygen/ui-theme';
import { images, useFile, useRender, useUrl } from '../../modules/common/files.tsx';
import { useApp } from '../../services.tsx';
import { ConsentFields, consentFrom, NO_CONSENT } from '../avatars/consent.tsx';
import { useTask } from '../common/use-task.ts';
import { parseScript, titleFrom } from '../common/script-text.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { handBrief } from '../agent/brief.ts';
import { applyStyle } from '../agent/style.ts';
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
import './tools.css';

const examples = [
  [
    'Product launch',
    'hero-commercial',
    'Meet the new camera.\n\nA wider lens brings more of the scene into focus.\n\nBring it on your next trip.',
  ],
  [
    'Team update',
    'hero-studio',
    'Welcome to our weekly update.\n\nThis week we shipped our new design.\n\nThank you for testing it with us.',
  ],
  [
    'Science lesson',
    'hero-ocean',
    'Where does sunlight disappear in the ocean?\n\nBelow a thousand meters, almost no sunlight remains.\n\nSome animals produce their own light.',
  ],
] as const;
const directory = [
  [
    'Audio to Video',
    'audio-to-video-converter',
    'model-cinema',
    'Make a video with an audio waveform, title and cover.',
  ],
  ['Image to Video', 'image-to-video', 'hero-commercial', 'Move across a photograph or product shot.'],
  ['AI Captions', 'ai-captions', 'hero-studio', 'Transcribe, correct and style subtitles.'],
  ['Text to Video', 'text-to-video', 'hero-ocean', 'Split your script into editable scenes.'],
  ['Photo avatar', '../avatars?new=1', 'avatar-presenter', 'Create a presenter from your own photo.'],
  ['Presentation to video', '../slides', 'hero-studio', 'Turn slides into editable video scenes.'],
  ['Video podcast', '../podcast', 'model-cinema', 'Prepare a two-host conversation.'],
  ['AI dubbing', '../translate', 'hero-ocean', 'Translate speech and mix new recordings.'],
] as const;
export function Tools() {
  const [query, setQuery] = useState('');
  const filtered = directory.filter(([name, , , desc]) =>
    (name + ' ' + desc).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="ht-directory">
      <h1>Video tools</h1>
      <p>Start with your own files or a sample. Edit and export in this browser.</p>
      <input
        aria-label="Search video tools"
        type="search"
        placeholder="Search video tools"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div>
        {filtered.map(([name, link, photo, desc]) => (
          <a key={link} href={link.startsWith('../') ? '#/' + link.slice(3) : '#/tool/' + link}>
            <img src={'./showcase/' + photo + '.jpg'} alt="" />
            <h2>
              {name} <ArrowRight size={21} />
            </h2>
            <p>{desc}</p>
          </a>
        ))}
      </div>
      {!filtered.length && (
        <p>
          No matching tools. <Button onClick={() => setQuery('')}>Clear search</Button>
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
function AspectSelect({ value, onChange }: { value: Aspect; onChange: (a: Aspect) => void }) {
  return (
    <label>
      Format
      <select value={value} onChange={(e) => onChange(e.target.value as Aspect)}>
        <option value="16:9">16:9 Landscape</option>
        <option value="9:16">9:16 Portrait</option>
        <option value="1:1">1:1 Square</option>
      </select>
    </label>
  );
}
export function TextTool() {
  const { store } = useApp(),
    task = useTask();
  const [text, setText] = useState<string>(examples[0][2]),
    [selected, setSelected] = useState(0),
    [aspect, shape] = useState<Aspect>('16:9'),
    [style, setStyle] = useState('Marker');
  const lines = parseScript(text);
  const create = () =>
    task.run(async () => {
      if (!lines.length || lines.length > 1000) throw Error('Use 1 to 1,000 scenes.');
      const project = draftProject({ title: titleFrom(lines[0]!), aspect, scripts: lines });
      applyStyle(project, { captions: style }, false);
      await openNew(store, project);
    });
  return (
    <section className="hp-split ht-split">
      <div>
        <Heading title="Text to Video">
          Write a script with blank lines between scenes. Edit the layout in Studio, or ask Video Agent to plan a
          storyboard first.
        </Heading>
        <div className="ht-examples">
          {examples.map(([name, photo, script], i) => (
            <button
              key={name}
              aria-pressed={selected === i}
              onClick={() => {
                setSelected(i);
                setText(script);
              }}
            >
              <img src={'./showcase/' + photo + '.jpg'} alt="" />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="hp-box ht-card">
        <h2>
          <FileText />
          Your script
        </h2>
        <textarea
          aria-label="Video script"
          value={text}
          maxLength={20000}
          rows={7}
          onChange={(e) => {
            setText(e.target.value);
            setSelected(-1);
          }}
        />
        <div className="ht-pair">
          <AspectSelect value={aspect} onChange={shape} />
          <label>
            Captions
            <select value={style} onChange={(e) => setStyle(e.target.value)}>
              {['Marker', 'Paper', 'Bottom line', 'Two colors', 'Highlighted words', 'Large and centered', 'None'].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </label>
        </div>
        <div className="ht-actions">
          <button className="hg-btn-cyan" disabled={!lines.length || task.busy} onClick={() => void create()}>
            Edit {lines.length} {lines.length === 1 ? 'scene' : 'scenes'} in Studio <ArrowRight size={16} />
          </button>
          <Button disabled={!text.trim() || task.busy} onClick={() => handBrief({ text, aspect })}>
            Plan with Agent
          </Button>
        </div>
        {task.error && <Notice tone="danger">{task.error}</Notice>}
      </div>
    </section>
  );
}

function Preview({ options }: { options: VideoOptions }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fraction, seek] = useState(0);
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  const url = useUrl(options.recording?.file);
  useEffect(() => {
    let released = false,
      active: ImageBitmap | undefined;
    setBitmap(undefined);
    seek(0);
    if (options.picture)
      void createImageBitmap(options.picture.blob)
        .then((pic) => {
          if (released) pic.close();
          else {
            active = pic;
            setBitmap(pic);
          }
        })
        .catch(() => setBitmap(undefined));
    return () => {
      released = true;
      active?.close();
    };
  }, [options.picture]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx && (!options.picture || bitmap)) drawFrame(ctx, options, fraction, bitmap);
  }, [options, bitmap, fraction]);
  return (
    <div className="ht-preview">
      <canvas ref={ref} {...dimensions(options.aspect)} aria-label="Video preview" />
      {url ? (
        <audio
          src={url}
          controls
          onTimeUpdate={(e) => seek(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
        />
      ) : (
        <label>
          Preview position
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={fraction}
            onChange={(e) => seek(Number(e.target.value))}
          />
        </label>
      )}
    </div>
  );
}

export function MediaTool({ audioFirst }: { audioFirst: boolean }) {
  const { store } = useApp(),
    task = useTask(),
    job = useRender('Last export'),
    file = useFile(images);
  const audio = useRef<HTMLInputElement>(null);
  const [mic, showMic] = useState(false),
    [script, setScript] = useState('');
  const [recording, setRecording] = useState<Recording>(),
    [consent, setConsent] = useState(NO_CONSENT);
  const [aspect, shape] = useState<Aspect>('16:9'),
    [motion, move] = useState(audioFirst ? 'Still' : 'Push in'),
    [seconds, duration] = useState(5),
    [title, name] = useState(''),
    [waveform, toggle] = useState(true);
  const options: VideoOptions = {
    aspect,
    motion,
    seconds,
    title,
    recording,
    waveform,
    consent: consentFrom(consent),
    picture: file.media,
  };
  const busy = job.busy || task.busy;
  const ready = Boolean(audioFirst ? recording : file.media) && (!recording || options.consent) && !busy;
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
          if (item)
            void task.run(async ({ signal }) => {
              const next = await recordingFrom(item);
              signal.throwIfAborted();
              setConsent(NO_CONSENT);
              setRecording(next);
            });
        }}
      />
      <button className={audioFirst && !recording ? 'hp-drop' : 'hg-btn-soft'} onClick={() => audio.current?.click()}>
        <AudioLines size={19} />
        {recording ? 'Replace audio' : 'Upload audio'}
      </button>
      <Button onClick={() => showMic(true)}>Record voiceover</Button>
      {mic && (
        <Modal open title="Record voiceover" onClose={() => showMic(false)}>
          <div className="ht-recorder">
            <label>
              Reading script (optional)
              <textarea className="input" rows={3} value={script} onChange={(e) => setScript(e.target.value)} />
            </label>
            <Recorder
              script=""
              local
              onUse={async (blob) => {
                const next = await recordingFrom(new File([blob], 'Voiceover.wav', { type: 'audio/wav' }));
                setConsent(NO_CONSENT);
                setRecording(next);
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
              setRecording(undefined);
              setConsent(NO_CONSENT);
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
      <button className={!audioFirst && !file.media ? 'hp-drop' : 'hg-btn-soft'} {...file.drop} onClick={file.choose}>
        <ImagePlus size={19} />
        {file.media ? 'Replace image' : 'Upload image'}
      </button>
      <div className="ht-actions">
        <Button onClick={file.library}>Media library</Button>
        {file.media ? (
          <Button onClick={file.reset}>Remove image</Button>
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
          <Heading title={audioFirst ? 'Audio to Video Converter' : 'Image to Video'}>
            {audioFirst
              ? 'Turn a voiceover or podcast recording into a video with a waveform, cover image and title.'
              : 'Create a camera move across a still image. Add a title or use a recording to set the length.'}
          </Heading>
          {file.media || recording ? (
            <Preview options={options} />
          ) : (
            <img
              className="ht-cover"
              src={audioFirst ? './showcase/model-cinema.jpg' : './showcase/hero-ocean.jpg'}
              alt=""
            />
          )}
        </div>
        <div className="hp-box ht-card">
          <fieldset disabled={busy}>
            <h2>{audioFirst ? 'Add your voiceover' : 'Choose a start frame'}</h2>
            {audioFirst ? audioPicker : picturePicker}
            {audioFirst ? picturePicker : audioPicker}
            <small>JPG, PNG or WebP up to 20 MB. Audio up to 50 MB and ten minutes.</small>
            <label>
              On-screen title
              <input
                type="text"
                placeholder="Optional"
                maxLength={75}
                value={title}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <div className="ht-pair">
              <AspectSelect value={aspect} onChange={shape} />
              {file.media && (
                <label>
                  Camera
                  <select value={motion} onChange={(e) => move(e.target.value)}>
                    {movements.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              )}
              {!recording && (
                <label>
                  Length
                  <select value={seconds} onChange={(e) => duration(Number(e.target.value))}>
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
                  <input type="checkbox" checked={waveform} onChange={(e) => toggle(e.target.checked)} />
                  Show waveform
                </label>
                <ConsentFields value={consent} subject="voice" onChange={setConsent} />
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
              Studio opens the original image, title and recording for editing. Waveform, timing and camera moves apply
              to direct exports. Try WebM if MP4 encoding is unavailable.
            </small>
          </fieldset>
          {task.error && <Notice tone="danger">{task.error}</Notice>}
          {job.status}
        </div>
      </section>
    </>
  );
}
