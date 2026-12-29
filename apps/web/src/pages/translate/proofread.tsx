import type { VoiceChoice } from '@openheygen/contracts';
import { encodeWav } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { paintCaptions } from '../../modules/clipping/segments.ts';
import { convert } from '../../modules/common/convert.ts';
import { useRender, useUrl, type Media } from '../../modules/common/files.tsx';
import { useApp } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { progressText, useTask } from '../common/use-task.ts';
import { DataNote, SetupNotice } from '../common/sources.tsx';
import type { LanguageTrack } from './video-draft.ts';
import { pronunciations } from '../glossary/apply.ts';
import { termStore } from '../glossary/terms.ts';
import { VoiceDialog } from '../voices/dialog.tsx';
import { combine, divide, dubPlan, mixDub, type DubCue } from './dubbing.ts';
import { dub, subtitles } from './timed.ts';

interface Props extends LanguageTrack {
  media: Media;
  language: string;
  change: (patch: Partial<LanguageTrack>) => void;
  onBusy: (busy: boolean) => void;
  disabled: boolean;
  seek: (seconds: number) => void;
}

export function Proofread({ rows, voice, captions, media, language, change, onBusy, disabled, seek }: Props) {
  const [picking, choose] = useState<number | null>(null);
  const [speaker, chooseSpeaker] = useState('');
  const edit = (rows: DubCue[]) => change({ rows });
  const [mix, setMix] = useState<{ rows: DubCue[]; voice: VoiceChoice | null; language: string; track: AudioBuffer; wav: Blob }>();
  const audio = mix?.rows === rows && mix.voice === voice && mix.language === language ? mix : undefined;
  const url = useUrl(audio?.wav);
  const app = useApp(), job = useRender('Last video export'), prep = useTask();
  useEffect(() => {
    onBusy(job.busy || prep.busy);
    return () => onBusy(false);
  }, [job.busy, prep.busy, onBusy]);
  const busy = job.busy || prep.busy || disabled;
  const wrong = rows.some((c, i) => !c.text.trim() || c.start < (rows[i - 1]?.end ?? 0) ||
    !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.end <= c.start || c.end > media.seconds + 0.001);
  const missing = rows.filter(c => !c.recording && !c.voice && !voice).length;
  const patch = (i: number, part: Partial<DubCue>) => edit(rows.map((c, j) => j === i ? { ...c, ...part } : c));
  const save = (vtt: boolean) => download(
    new Blob([subtitles(rows, vtt)], { type: vtt ? 'text/vtt' : 'application/x-subrip' }),
    fileName(media.name + '-' + language, vtt ? 'vtt' : 'srt'),
  );
  const burn = () => job.render((signal, tick) =>
    convert(media, { width: media.width, height: media.height, paint: paintCaptions(rows, 1, 0) }, signal, tick),
  );
  const build = async (signal: AbortSignal, tick: (n: number) => void) => {
    if (audio) return audio.track;
    if (media.seconds > 600 || rows.length > 200) throw Error('Dub up to ten minutes and 200 cues at a time.');
    if (rows.some((r, i) => i > 0 && rows[i - 1]!.end > r.start)) throw Error('Sort the cues and remove overlaps first.');
    const source = app.bound('voice'), stage = source?.adapter.voice;
    const plan = dubPlan(rows, voice, source?.adapter.manifest.id, pronunciations(termStore.get(), language));
    const requests = plan.flatMap(row => 'request' in row ? [row.request] : []);
    if (requests.length) {
      if (!stage || !source) throw Error('Select a voice source or attach local recordings.');
      if (requests.some(r => r.text.length > stage.maxChars)) throw Error('A subtitle is too long for this voice. Shorten the cue.');
      const costs = requests.map(r => stage.estimate(r).usd);
      const cost = costs.includes(null) ? 'unknown' : '$' + costs.reduce<number>((n, v) => n + (v ?? 0), 0).toFixed(4);
      if ((source.adapter.manifest.location === 'remote' || costs.some(c => c !== 0)) &&
        !confirm('Send ' + requests.length + ' subtitle texts to ' + source.adapter.manifest.name +
          ' for speech? Estimated cost ' + cost + '. Your recordings and video stay local.'))
        throw Error('Voice generation cancelled.');
    }
    const clips: Blob[] = [];
    for (const row of plan) {
      signal.throwIfAborted();
      clips.push('clip' in row ? row.clip : (await stage!.speak({ ...row.request, language: language || undefined },
        { signal, credentials: source!.credentials })).audio);
      tick(0.5 * clips.length / rows.length);
    }
    const track = await mixDub(media.seconds, rows, clips, signal);
    signal.throwIfAborted();
    const wav = encodeWav({ samples: track.getChannelData(0), sampleRate: track.sampleRate, durationSec: track.duration });
    setMix({ rows, voice, language, track, wav });
    return track;
  };
  const replace = () => job.render(async (signal, tick) => {
    if (!window.VideoEncoder || !window.AudioEncoder) throw Error('Use a browser with WebCodecs support.');
    return dub(media, rows, await build(signal, tick), signal, tick, captions);
  });
  return <>
    <div className="tr-end">
      <h3>Review and edit · {rows.length} {rows.length === 1 ? 'cue' : 'cues'}</h3>
      <Button disabled={busy} onClick={() => choose(-1)}>{voice?.name ?? 'Choose dubbing voice'}</Button>
    </div>
    <SetupNotice stage="voice" purpose="Generating speech">You can also attach recordings to every line.</SetupNotice>
    <DataNote stage="voice"/>
    {language && app.bound('voice')?.adapter.manifest.id === 'browser-voice' && language !== 'English' &&
      <Notice tone="warn">Your current voice speaks English. Attach recordings or <a href="#/settings?stage=voice">choose a voice for {language}</a> before you dub.</Notice>}
    <div className="pg-row">
      {[...new Set(rows.flatMap(c => c.speaker ? [c.speaker] : []))].map(name =>
        <Button key={name} disabled={busy} onClick={() => { chooseSpeaker(name); choose(-2); }}>Set voice for {name}</Button>)}
    </div>
    <p className="small muted">Set a default voice, override it by cue or attach authorized recordings. Long lines speed up to fit. Merging keeps the first voice. Dubbing replaces the entire soundtrack.</p>
    <div className="tr-cues">
      {rows.map((row, i) => <article className="tr-cue" key={i}>
        <div className="pg-row">
          <Button onClick={() => seek(row.start)}>Cue {i + 1}</Button>
          {row.speaker && <span>{row.speaker}</span>}
          {(['start', 'end'] as const).map(k => <label key={k}>
            {k === 'start' ? 'Start' : 'End'} (s){' '}
            <input type="number" min={0} max={media.seconds} step=".001" disabled={busy}
              value={Number(row[k].toFixed(3))} onChange={e => patch(i, { [k]: Number(e.target.value) })} />
          </label>)}
          <Button variant="quiet" disabled={busy || !!row.recording || !/\S\s+\S/.test(row.text) || row.end - row.start < .2 || rows.length >= 1000} onClick={() => edit(divide(rows, i))}>Split</Button>
          <Button variant="quiet" disabled={busy || !rows[i+1] || row.speaker !== rows[i+1]?.speaker || !!row.recording || !!rows[i+1]?.recording || row.end > (rows[i+1]?.start ?? 0)} onClick={() => edit(combine(rows, i))}>Merge next</Button>
        </div>
        <textarea rows={2} className="input" aria-label={'Cue ' + (i+1) + ' text'} dir="auto" value={row.text} disabled={busy} onChange={e => patch(i, { text: e.target.value })}/>
        <div className="pg-row">
          {row.recording ? <>
            <span>{row.recording.name}</span>
            <Button disabled={busy} onClick={() => patch(i, { recording: undefined })}>Remove recording</Button>
          </> : <>
            <Button disabled={busy} onClick={() => choose(i)}>{row.voice?.name ?? voice?.name ?? 'Set cue voice'}</Button>
            {row.voice && <Button variant="quiet" disabled={busy} onClick={() => patch(i, { voice: undefined })}>Use default</Button>}
            <label className="btn pg-file">Attach recording
              <input className="sr-only" type="file" accept="audio/*" disabled={busy} aria-label={'Recording for cue ' + (i + 1)}
                onChange={e => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  if (!f.type.startsWith('audio/') || f.size > 25 * 1024 ** 2) return prep.fail('Choose an audio file up to 25 MB.');
                  if (confirm('Do you have permission to use this recording and the voices in it for this dub? It stays in this browser.'))
                    patch(i, { recording: f });
                }} />
            </label>
          </>}
        </div>
      </article>)}
    </div>
    {wrong && <Notice tone="danger">Add the missing text or correct overlapping times. Each line must fit inside the video.</Notice>}
    <div className="pg-row">
      <Button disabled={wrong} onClick={() => save(false)}>Download SRT</Button>
      <Button disabled={wrong} onClick={() => save(true)}>Download WebVTT</Button>
      <Button disabled={wrong || busy} onClick={() => void burn()}>Burn captions into video</Button>
    </div>
    <label className="pg-check"><input type="checkbox" disabled={busy} checked={captions} onChange={e => change({ captions: e.target.checked })} />Include captions in dubbed video</label>
    {missing > 0 && <p className="small muted">{missing} {missing === 1 ? 'cue needs' : 'cues need'} a voice or recording.</p>}
    <div className="pg-row">
      {prep.busy ? <>
        <span role="status">{progressText(prep.progress, 'Preparing the first line…')}</span>
        <Button onClick={prep.cancel}>Cancel audio</Button>
      </> : <Button disabled={wrong || busy || !!missing || !!audio} onClick={() => prep.run(async ({ signal, onProgress }) => {
        await build(signal, fraction => onProgress({ phase: 'running',
          note: fraction >= .5 ? 'Mixing the recording…' : `Prepared ${Math.round(fraction * 2 * rows.length)} of ${rows.length} lines` }));
      })}>Preview dub</Button>}
      <Button variant="primary" disabled={wrong || busy || !!missing} onClick={replace}>Dub and export WebM</Button>
    </div>
    {prep.error && <Notice tone="danger">{prep.error}</Notice>}
    {audio && url && <div className="pg-row">
      <audio aria-label="Dub preview" style={{ maxWidth:'100%' }} controls src={url} />
      <a href={url} className="btn" download={fileName(media.name + '-' + language, 'wav')}>Download WAV</a>
    </div>}
    {picking !== null && <VoiceDialog open value={rows[picking]?.voice ?? voice}
      onPick={v => {
        if (picking === -2) edit(rows.map(row => row.speaker === speaker ? { ...row, voice: v } : row));
        else if (picking === -1) change({ voice: v });
        else patch(picking, { voice: v });
        choose(null);
      }}
      onClose={() => choose(null)} />}
    {job.status}
  </>;
}
