import { useEffect, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { inspect, useUrl } from '../../modules/common/files.tsx';
import { DraftBar, Example, useVideoInput } from '../../modules/common/media-draft.tsx';
import type { DubCue } from './dubbing.ts';
import { SourceTiming } from './source.tsx';
import { Proofread } from './proofread.tsx';
import { LANGUAGES } from '../common/languages.ts';
import { protectTranslation } from '../glossary/apply.ts';
import { termStore } from '../glossary/terms.ts';
import { progressText, useTask } from '../common/use-task.ts';
import { useToolDraft } from '../common/tool-draft.ts';
import { publicFile } from '../common/public-file.ts';
import { DataNote, SetupNotice } from '../common/sources.tsx';
import { CaptionTranscription } from '../platform/caption-transcribe.tsx';
import { importCaptions } from '../platform/caption-track.ts';
import { postcardScript, readScriptFile } from './intake.ts';
import type { pendingVideo } from './transfer.ts';
import { recording, spokenCues, track, translatedCues, updateTrack } from './video-draft.ts';

export function useVideoTranslation(targets: string[], incoming: ReturnType<typeof pendingVideo>) {
  const app = useApp(), task = useTask(), transcription = useTask(), source = app.bound('translate');
  const draft = useToolDraft('translation-video', recording(targets, ''));
  const { media, active, tracks, original, languages, transcript } = draft.value;
  const current = tracks.get(active)!;
  const cues = tracks.get('')!.rows;
  const video = useRef<HTMLVideoElement>(null);
  const [rendering, setRendering] = useState(false);
  const locked = task.busy || rendering || transcription.busy || draft.saving || !draft.ready;
  const f = useVideoInput(file => draft.set(recording(languages, original, file)));
  const url = useUrl(media?.blob);
  const consumed = useRef(false);
  useEffect(() => {
    if (!draft.ready || !incoming || consumed.current) return;
    consumed.current = true;
    let rows: DubCue[] = [];
    if (incoming.subtitles) {
      try { rows = spokenCues(importCaptions(incoming.subtitles, 'captions.srt', incoming.media.seconds)); }
      catch { task.fail('The saved captions could not be loaded. Import a caption file or transcribe this video.'); }
    }
    // Undo can bring back the previous saved video. Opening an input never overwrites that saved copy.
    draft.set(recording(incoming.language ? [incoming.language] : targets, '', incoming.media, rows));
  }, [draft.ready, draft.set, incoming, targets, task.fail]);

  const translate = () => task.run(async ctx => {
    const stage = source?.adapter.translate;
    if (!source || !stage || !cues.length || !languages.length) throw Error('Choose a translation source, languages and subtitles.');
    if (languages.some(l => tracks.has(l)) && !confirm('Replace the existing cues and recordings for the selected languages?')) return;
    if (source.adapter.manifest.location === 'remote' &&
      !confirm(`Send ${cues.length} subtitle texts to ${source.adapter.manifest.name} for ${languages.length} translation(s)? The exact charge is unknown. Your video stays local.`)) return;
    const terms = termStore.get();
    for (const language of languages) {
      const output: DubCue[] = [];
      for (let i = 0; i < cues.length; i += 24) {
        ctx.signal.throwIfAborted();
        const chunk = cues.slice(i, i + 24);
        const rules = protectTranslation(terms, language, chunk.map(c => c.text));
        ctx.onProgress({ phase: 'running', note: `Translating to ${language} · lines ${i + 1}–${i + chunk.length} of ${cues.length}` });
        const { texts } = await stage.translate(
          { texts: rules.inputs, sourceLanguage: original || undefined, targetLanguage: language },
          { ...ctx, credentials: source.credentials },
        );
        ctx.signal.throwIfAborted();
        output.push(...translatedCues(chunk, texts).map((row, k) => ({ ...row, text: rules.restore(row.text, k) })));
      }
      draft.set(previous => updateTrack(previous, language, track(output)));
    }
  });
  const link = () => {
    const address = prompt('Paste a direct HTTPS link to a video you have rights to use. Your browser will request the file without credentials.');
    if (address) void task.run(async ({ signal }) => {
      const blob = await publicFile(address, 512, signal);
      signal.throwIfAborted();
      const selected = await inspect(blob, new URL(address).hostname);
      signal.throwIfAborted();
      draft.set(recording(languages, original, selected));
    });
  };
  const reset = (rows: DubCue[]) => draft.set(recording(languages, original, media, rows));
  const remove = () => {
    task.cancel();
    transcription.cancel();
    draft.set(recording(languages, original));
  };
  const load = (file: File) => task.run(async ({ signal }) => {
    const rows = await readScriptFile(file, media!.seconds);
    signal.throwIfAborted();
    if (!cues.length || confirm('Replace all existing cues and recordings with the new script?')) reset(rows);
  });
  const ready = !!source?.adapter.translate && !!languages.length && !!cues.length && !locked && cues.every(row => row.text.trim());
  const work = <>
    {f.input}
    {(media || draft.canUndo || draft.canRedo || draft.error) && <DraftBar draft={draft} locked={locked}
      snapshot={() => ({ ...draft.value, position: video.current?.currentTime ?? draft.value.position })}/>}
    {(task.error || task.warning) && <Notice tone="danger">{task.error ?? task.warning}</Notice>}
    {task.busy && <div className="pg-row">
      <span role="status">{progressText(task.progress, 'Reading the file…')}</span>
      <Button onClick={task.cancel}>Cancel</Button>
    </div>}
  </>;
  const example = <Example load={async (blob, name) => {
    const file = await inspect(blob, name);
    draft.set(recording(languages, 'English', file, postcardScript(file.seconds)));
  }}/>;
  const view = media ? (
    <section className="tr-card" aria-label="Source video">
      <div className="tr-top">
        <h2>{media.name}</h2>
        <Button disabled={locked} onClick={remove}>Choose something else</Button>
      </div>
      <SourceTiming key={url} media={media} />
      <video controls playsInline src={url || undefined} ref={video}
        onLoadedMetadata={e => { e.currentTarget.currentTime = draft.value.position; }}
        style={{ width: '100%', maxHeight: 360, background: '#111', borderRadius: 12 }}/>
      <div className="pg-row">
        <label className="btn pg-file">
          Import subtitles or script
          <input type="file" aria-label="Import subtitles or script" className="sr-only" disabled={locked}
            accept=".srt,.vtt,.txt,.md" onChange={e => {
              const file = e.target.files?.[0];
              if (file) void load(file);
              e.target.value = '';
            }}/>
        </label>
        {!cues.length && <Button disabled={locked}
          onClick={() => reset([{ start: 0, end: media.seconds, text: '' }])}>Type a voiceover</Button>}
      </div>
      <CaptionTranscription key={url} media={media} task={transcription} locked={locked} language={original}
        onWords={(words, language) => draft.replace(previous => ({ ...previous, transcript: { words, language } }))}
        onCues={lines => reset(spokenCues(lines))}/>
      {transcript && <details className="tr-words">
        <summary>{transcript.language} · {transcript.words.length} word timings</summary>
        <p className="small muted">Original transcript. Select a word to check its timing in the video.</p>
        {transcript.words.map(({text,timestamp:[start,end]},i)=>
          <Button key={i} disabled={start===null} onClick={()=>{if(video.current && start!==null) video.current.currentTime=start;}}>
            {text.trim()} <small>{start?.toFixed(2) ?? '…'}–{end?.toFixed(2) ?? '…'} s</small>
          </Button>)}
      </details>}
      <p className="small muted">
        SRT and WebVTT keep their times. Text and Markdown divide the video by paragraph length.
        Set a language above to translate automatically, or make a copy below and edit it yourself.
      </p>
      <SetupNotice stage="translate" purpose="Automatic translation">Save the draft before leaving to keep your video.</SetupNotice>
      <DataNote stage="translate"/>
      {current.rows.length > 0 && <>
        <div className="tr-pills">
          {[...tracks.keys()].map(key => (
            <button key={key} disabled={locked} aria-pressed={active === key}
              onClick={() => draft.replace(previous => ({ ...previous, active: key }))}>
              {key || 'Original'}
            </button>
          ))}
        </div>
        <label className="field">Create a manual translation
          <select className="input" disabled={locked} value="" onChange={e => {
            const target = e.target.value;
            if (!target) return;
            const copy = cues.map(({ text, start, end, speaker, face, overlap }) =>
              ({ text, start, end, speaker, face, overlap }));
            draft.set(previous => updateTrack(previous, target, track(copy)));
          }}>
            <option value="">Copy the original and edit locally…</option>
            {LANGUAGES.filter(l => !tracks.has(l) && l !== original).map(l => <option key={l}>{l}</option>)}
          </select>
        </label>
        {tracks.size > 1 && <p className="small muted">Each language keeps its own words, voices and timing. Importing a new source script clears all languages.</p>}
        <Proofread key={active + url} rows={current.rows} options={current.options} media={media} language={active || original} disabled={locked}
          onBusy={setRendering}
          edit={rows => draft.set(previous => updateTrack(previous, active, { rows }))}
          setOptions={options => draft.set(previous => updateTrack(previous, active, { options }))}
          seek={seconds => { if (video.current) video.current.currentTime = seconds; }}/>
      </>}
    </section>
  ) : null;
  return { ...f, media, view, ready, translate, link, work, remove, draft, locked, example };
}
