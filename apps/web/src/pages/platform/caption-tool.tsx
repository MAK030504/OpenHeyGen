import { useRef, useState, useEffect } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { FileVideo, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { paintCaptions, type Cue } from '../../modules/clipping/segments.ts';
import { useFile, useRender, type Media } from '../../modules/common/files.tsx';
import { convert, dimensions } from '../../modules/common/convert.ts';
import { TranscribeButton } from '../common/transcribe-button.tsx';
import { readTimed, subtitles } from '../translate/timed.ts';
import { divide, combine } from '../translate/dubbing.ts';
import { download, fileName } from '../common/format.ts';
import { useTask } from '../common/use-task.ts';
import { Heading } from './tools.tsx';

export function captionIssue(rows: Cue[], duration: number) {
  const i = rows.findIndex(
    (r, i) =>
      !r.text.trim() ||
      !Number.isFinite(r.start) ||
      !Number.isFinite(r.end) ||
      r.start < (rows[i - 1]?.end ?? 0) ||
      r.end <= r.start ||
      r.end > duration + 0.001,
  );
  return i === -1 ? '' : 'Check caption ' + (i + 1) + '. Use nonempty text and non-overlapping times within the clip.';
}
export function CaptionTool() {
  const f = useFile();
  return (
    <>
      {f.input}
      {f.media && f.url ? (
        <CaptionEditor key={f.url} media={f.media} url={f.url} close={f.reset} />
      ) : (
        <section className="hp-split ht-split">
          <Heading title="AI Caption Generator">
            Add subtitles to a video, correct the timing and choose a style. Import your own transcript or transcribe on
            this device with Whisper.
          </Heading>
          <div className="hp-box ht-card">
            <button className="hp-drop" onClick={f.choose} {...f.drop}>
              <FileVideo />
              <b>Upload a video</b>MP4, MOV or WebM up to 512 MB
            </button>
            <Button onClick={f.library}>Choose from library</Button>
            <small>
              Download SRT or WebVTT, or burn captions directly into an MP4 or WebM. Automatic transcription needs a
              model download.
            </small>
          </div>
        </section>
      )}
    </>
  );
}
function CaptionEditor({ media, url, close }: { media: Media; url: string; close: () => void }) {
  const [rows, set] = useState<Cue[]>([]),
    [style, select] = useState(1),
    [height, setHeight] = useState(84),
    [now, seek] = useState(0),
    [playing, setPlaying] = useState(false),
    [muted, setMuted] = useState(false),
    [native, setNative] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const importTask = useTask(),
    job = useRender('Last export');
  const issue = captionIssue(rows, media.seconds);
  const locked = job.busy || importTask.busy;
  const size = dimensions(media, 'original');
  useEffect(() => {
    const ctx = overlay.current?.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size.width, size.height);
      paintCaptions(rows, style, 0, height/100)(ctx, now);
    }
  }, [rows, style, height, now, size.width, size.height]);
  const change = (i: number, patch: Partial<Cue>) => set(rows.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const save = (vtt: boolean) =>
    download(
      new Blob([subtitles(rows, vtt)], { type: vtt ? 'text/vtt' : 'application/x-subrip' }),
      fileName(media.name.replace(/\.[^.]+$/, ''), vtt ? 'vtt' : 'srt'),
    );
  return (
    <section className="hp-split ht-split ht-captions">
      <div>
        <Heading title="Edit captions">
          {media.name} · {media.seconds.toFixed(2)} seconds
        </Heading>
        <div className="ht-player" style={{ maxWidth: Math.min(600, (400 * media.width) / media.height) }}>
          <video
            ref={video}
            src={url}
            playsInline
            controls={native}
            muted={muted}
            onVolumeChange={e => setMuted(e.currentTarget.muted)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
            onSeeked={(e) => seek(e.currentTarget.currentTime)}
          />
          <canvas aria-hidden="true" ref={overlay} {...size} />
        </div>
        {!native && (
          <div className="ht-transport">
            <Button aria-label={playing ? 'Pause preview' : 'Play preview'} onClick={() => {
              if (playing) video.current?.pause();
              else void video.current?.play().catch(() => setNative(true));
            }}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </Button>
            <output>{now.toFixed(2)} s</output>
            <input type="range" aria-label="Video position" value={now} min={0} max={media.seconds} step=".001"
              onChange={e => { const t=e.target.valueAsNumber; seek(t); video.current!.currentTime=t; }} />
            <Button aria-label={muted ? 'Unmute preview' : 'Mute preview'} onClick={() => setMuted(!muted)}>
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </Button>
          </div>
        )}
        <div className="ht-actions">
          <Button onClick={() => setNative(!native)}>{native ? 'Caption controls' : 'Browser controls'}</Button>
          <Button disabled={locked} onClick={close}>
            Change video
          </Button>
          <TranscribeButton media={media} disabled={locked} onCues={set} />
        </div>
      </div>
      <div className="hp-box ht-card">
        <fieldset disabled={locked}>
          <label>
            Import SRT, VTT or text
            <input
              type="file"
              accept=".srt,.vtt,.txt,.md"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f)
                  void importTask.run(async ({ signal }) => {
                    if (f.size > 2000000) throw Error('Choose subtitles up to 2 MB.');
                    const data = readTimed(await f.text(), f.name, media.seconds);
                    signal.throwIfAborted();
                    set(data.map((c) => ({ ...c, end: Math.min(c.end, media.seconds) })));
                  });
              }}
            />
          </label>
          <label>
            Caption style
            <select value={style} onChange={(e) => select(Number(e.target.value))}>
              {['Subtle Gray', 'Shadow Mint', 'Subtle Cyan', 'Stamp Red', 'Retro Gold'].map((name, i) => (
                <option value={i + 1} key={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Caption position · {height}% down
            <input type="range" aria-label="Caption position" min="12" max="92" value={height}
              onChange={e => setHeight(e.target.valueAsNumber)} />
          </label>
          <div className="ht-cues">
            {rows.map((c, i) => (
              <article key={i} data-active={c.start <= now && now < c.end}>
                <div className="ht-pair">
                  {(['start', 'end'] as const).map((k) => (
                    <label key={k}>
                      {k === 'start' ? 'Start' : 'End'} (s)
                      <input
                        aria-label={k + ' ' + (i + 1)}
                        type="number"
                        min="0"
                        step=".001"
                        value={Number.isFinite(c[k]) ? c[k] : ''}
                        onChange={(e) => change(i, { [k]: e.target.valueAsNumber })}
                      />
                    </label>
                  ))}
                </div>
                <textarea
                  rows={2}
                  aria-label={'Caption ' + (i + 1)}
                  value={c.text}
                  dir="auto"
                  maxLength={1000}
                  onChange={(e) => change(i, { text: e.target.value })}
                />
                <div className="ht-actions">
                  <Button
                    disabled={!Number.isFinite(c.start)}
                    onClick={() => {
                      video.current!.currentTime = c.start;
                    }}
                  >
                    Seek
                  </Button>
                  <Button
                    disabled={rows.length >= 1000 || c.end - c.start < 0.2 || !c.text.trim().match(/\s/)}
                    onClick={() => set(divide(rows, i))}
                  >
                    Split
                  </Button>
                  <Button
                    disabled={i + 1 === rows.length || c.end > rows[i + 1]!.start}
                    onClick={() => set(combine(rows, i))}
                  >
                    Merge next
                  </Button>
                  <Button onClick={() => set(rows.filter((r) => r !== c))}>Delete</Button>
                </div>
              </article>
            ))}
          </div>
          <Button
            disabled={rows.length >= 1000 || now >= media.seconds || rows.some((r) => r.start <= now && now < r.end)}
            onClick={() => {
              const start = Math.floor(now * 1000) / 1000;
              set(
                [
                  ...rows,
                  {
                    start,
                    end: Math.min(start + 2, media.seconds, rows.find((r) => r.start > start)?.start ?? Infinity),
                    text: '',
                  },
                ].sort((a, b) => a.start - b.start),
              );
            }}
          >
            Add caption at playhead
          </Button>
          {issue && <Notice tone="warn">{issue}</Notice>}
          {importTask.error && <Notice tone="danger">{importTask.error}</Notice>}
          <div className="ht-actions">
            {[false, true].map((mp4) => (
              <button
                className="hg-btn-cyan"
                disabled={!rows.length || !!issue}
                key={String(mp4)}
                onClick={() =>
                  void job.render((signal, tick) =>
                    convert(media, { ...size, mp4, paint: paintCaptions(rows, style, 0, height/100) }, signal, tick),
                  )
                }
              >
                Export {mp4 ? 'MP4' : 'WebM'}
              </button>
            ))}
          </div>
          <div className="ht-actions">
            <Button disabled={!rows.length || !!issue} onClick={() => save(false)}>
              Download SRT
            </Button>
            <Button disabled={!rows.length || !!issue} onClick={() => save(true)}>
              Download VTT
            </Button>
          </div>
          <small>
            Text files use proportional timing. Check it against the video. Switch to WebM if your browser cannot encode
            MP4.
          </small>
        </fieldset>
        {job.status}
      </div>
    </section>
  );
}
