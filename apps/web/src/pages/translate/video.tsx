import { useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { useFile, type Media } from '../../modules/common/files.tsx';
import type { Cue } from '../../modules/clipping/segments.ts';
import type { DubCue } from './dubbing.ts';
import { SourceTiming } from './source.tsx';
import { Proofread } from './proofread.tsx';
import { LANGUAGES } from '../common/languages.ts';
import { protectTranslation } from '../glossary/apply.ts';
import { termStore } from '../glossary/terms.ts';
import { useTask } from '../common/use-task.ts';
import { publicFile } from '../common/public-file.ts';
import { readTimed } from './timed.ts';
import type { SpeechPart } from '../common/transcribe.ts';
import { TranscribeButton } from '../common/transcribe-button.tsx';

export function useVideoTranslation(original: string, languages: string[], initial?: Media, subtitles?: string) {
  const f = useFile(undefined, initial),
    app = useApp(),
    task = useTask(),
    source = app.bound('translate');
  const [cues, set] = useState<DubCue[]>(() => {
    if (!initial || !subtitles) return [];
    try { return readTimed(subtitles, 'captions.srt', initial.seconds); }
    catch { return []; }
  }),
    [results, put] = useState<Record<string, DubCue[]>>({}),
    [active, show] = useState('');
  const [transcribing,processing] = useState(false);
  const [transcript,remember] = useState<{words:SpeechPart[];language:string}>();
  const busy = transcribing || task.busy;
  const video = useRef<HTMLVideoElement>(null);
  const rows = results[active] ?? cues;
  const translate = () =>
    task.run(async (ctx) => {
      const stage = source?.adapter.translate;
      if (!source || !stage || !cues.length) throw Error('Choose a translation source and add subtitles.');
      if (
        source.adapter.manifest.location === 'remote' &&
        !confirm(
          `Send ${cues.length} subtitle texts to ${source.adapter.manifest.name} for ${languages.length} translation(s)? The exact charge is unknown. Your video stays local.`,
        )
      )
        return;
      if (languages.some(l => results[l]) && !confirm('Replace the existing cues and recordings for the selected languages?')) return;
      const terms = termStore.get();
      for (const language of languages) {
        const output: Cue[] = [];
        for (let i = 0; i < cues.length; i += 24) {
          ctx.signal.throwIfAborted();
          const chunk = cues.slice(i, i + 24);
          const rules = protectTranslation(
            terms,
            language,
            chunk.map((c) => c.text),
          );
          const { texts } = await stage.translate(
            { texts: rules.inputs, sourceLanguage: original || undefined, targetLanguage: language },
            { ...ctx, credentials: source.credentials },
          );
          if (texts.length !== chunk.length) throw Error('Translation is missing cues. Try a shorter subtitle file.');
          output.push(...chunk.map((c, k) => ({ start: c.start, end: c.end, text: rules.restore(texts[k]!, k) })));
        }
        put((prev) => ({ ...prev, [language]: output }));
        show(language);
      }
    });
  const link = () => {
    const address = prompt(
      'Paste a direct HTTPS link to a video you have rights to use. Your browser will request the file without credentials.',
    );
    if (address)
      void task.run(async ({ signal }) => {
        const blob = await publicFile(address, 512, signal);
        await f.load(blob, new URL(address).hostname);
      });
  };
  const reset = (list: Cue[]) => {
    remember(undefined);
    set(list);
    put({});
    show('');
  };
  const remove = () => {
    task.cancel();
    reset([]);
    f.reset();
  };
  const media = f.media;
  const load = (file: File) =>
    task.run(async () => {
      if (file.size > 2 * 1024 ** 2) throw Error('Choose a subtitle file under 2 MB.');
      const rows = readTimed(await file.text(), file.name, media!.seconds);
      if (!cues.length || confirm('Replace all existing cues and recordings with the new script?')) reset(rows);
    });
  const edit = (list: DubCue[]) => {
    if (active) put({ ...results, [active]: list });
    else set(list);
  };
  const ready = !!source && !!languages.length && !!cues.length && !busy;
  const work = (
    <>
      {f.input}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      {task.busy ? <Button onClick={task.cancel}>Cancel</Button> : null}
    </>
  );
  const view = media ? (
    <section className="tr-card" aria-label="Source video">
      <div className="tr-top">
        <h2>{media.name}</h2>
        <Button disabled={busy} onClick={remove}>
          Choose something else
        </Button>
      </div>
      <SourceTiming media={media} />
      <video
        controls
        playsInline
        src={f.url || undefined}
        ref={video}
        style={{ width: '100%', maxHeight: 360, background: '#111', borderRadius: 12 }}
      />
      <div className="pg-row">
        <label className="btn pg-file">
          Import subtitles or script
          <input
            type="file"
            aria-label="Import subtitles or script"
            className="sr-only"
            disabled={busy}
            accept=".srt,.vtt,.txt,.md"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load(file);
              e.target.value = '';
            }}
          />
        </label>
        <TranscribeButton media={media} onCues={reset} disabled={task.busy} language={original}
          onBusy={processing} onWords={(words,language)=>remember({words,language})} />
      </div>
      <p className="small muted">Automatic transcription runs on this device. Whisper Tiny downloads 44 MB on first use.
        Choose the original language above or let Whisper detect it.</p>
      {transcript && <details className="tr-words">
        <summary>{transcript.language} · {transcript.words.length} word timings</summary>
        <p className="small muted">Original transcript. Select a word to check its timing in the video.</p>
        {transcript.words.map(({text,timestamp:[start,end]},i)=>
          <Button key={i} disabled={start===null} onClick={()=>{if(video.current && start!==null) video.current.currentTime=start;}}>
            {text.trim()} <small>{start?.toFixed(2) ?? '…'}–{end?.toFixed(2) ?? '…'} s</small>
          </Button>)}
      </details>}
      {!cues.length && initial === media && subtitles ? <Notice tone="warn">The saved captions could not be loaded. Import a caption file or transcribe this video.</Notice> : null}
      <p className="small muted">
        SRT and WebVTT keep their times. TXT and Markdown divide the video by paragraph length. Create a manual translation below or use a translation source with the language selector above.
      </p>
      {rows.length ? (
        <>
          <div className="tr-pills">
            {['', ...Object.keys(results)].map((key) => (
              <button key={key} aria-pressed={active === key} onClick={() => show(key)}>
                {key || 'Original'}
              </button>
            ))}
          </div>
          <label className="field">Create a manual translation
            <select className="input" disabled={busy} value="" onChange={e => {
              const target = e.target.value;
              if (!target) return;
              put({ ...results, [target]: cues.map(({ text, start, end }) => ({ text, start, end })) });
              show(target);
            }}>
              <option value="">Copy the original and edit locally…</option>
              {LANGUAGES.filter(l => !results[l] && l !== original).map(l => <option key={l}>{l}</option>)}
            </select>
          </label>
          {Object.keys(results).length > 0 && <p className="small muted">Each language has independent cues. Importing a new source script clears all languages.</p>}
          <Proofread key={active} rows={rows} media={media} language={active || original} disabled={busy}
            edit={edit} seek={seconds => { if (video.current) video.current.currentTime = seconds; }} />
        </>
      ) : null}
    </section>
  ) : null;
  return { ...f, view, ready, translate, link, work, remove };
}
