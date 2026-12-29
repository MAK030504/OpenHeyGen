import type { VoiceChoice } from '@openheygen/contracts';
import { encodeWav } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useId, useMemo, useState } from 'react';
import { paintCaptions } from '../../modules/clipping/segments.ts';
import { convert } from '../../modules/common/convert.ts';
import { useRender, useUrl, type Media } from '../../modules/common/files.tsx';
import { useApp } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { DataNote, SetupNotice } from '../common/sources.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { pronunciations } from '../glossary/apply.ts';
import { termStore } from '../glossary/terms.ts';
import { VoiceDialog } from '../voices/dialog.tsx';
import { SpeakerFace } from './speaker-face.tsx';
import { findSpeakers, suggestSpeakers } from './speakers.ts';
import { addDialogue, assignVoice, combine, divide, dubPlan, mixDub, type DubCue, type DubOptions } from './dubbing.ts';
import { dub, subtitles } from './timed.ts';

interface Props {
  media: Media;
  language: string;
  rows: DubCue[];
  options?: DubOptions;
  setOptions?: (value: DubOptions) => void;
  onBusy?: (busy: boolean) => void;
  edit: (rows: DubCue[]) => void;
  disabled: boolean;
  seek: (seconds: number) => void;
}

export function Proofread({ rows, media, language, edit, disabled, seek, onBusy, options, setOptions }: Props) {
  const [picking, choose] = useState<number | string | null>(null);
  const [local, setLocal] = useState<DubOptions>({});
  const settings = options ?? local;
  const update = (change: Partial<DubOptions>) => (setOptions ?? setLocal)({ ...settings, ...change });
  const voice = settings.voice ?? null;
  const captions = settings.captions !== false;
  const [face, mark] = useState<number>();
  const [progress, report] = useState('');
  const detect = useTask();
  const choices = useId();
  const speakers = Array.from(new Set(rows.map(row => row.speaker?.trim()).filter((name):name is string => !!name)));
  const [mix, setMix] = useState<{ rows: DubCue[]; voice: VoiceChoice | null; language: string; track: AudioBuffer; wav: Blob }>();
  const audio = mix?.rows === rows && mix.voice === voice && mix.language === language ? mix : undefined;
  const url = useUrl(audio?.wav);
  const revision = useMemo(() => ({media, rows, voice, language, captions}), [media, rows, voice, language, captions]);
  const app = useApp(), job = useRender('Last video export', revision), prep = useTask();
  const busy = job.busy || prep.busy || detect.busy || disabled;
  useEffect(() => { onBusy?.(job.busy || prep.busy || detect.busy); }, [job.busy, prep.busy, detect.busy, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  const wrong = rows.some((c) => !c.text.trim() || c.start < 0 ||
    !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.end <= c.start || c.end > media.seconds + 0.001);
  const missing = rows.filter(c => !c.recording && !c.voice && !voice).length;
  const provider = app.bound('voice')?.adapter.manifest.id;
  const needsSpeech = rows.some(row => !row.recording);
  const unavailable = rows.some(row => !row.recording && (row.voice || voice) &&
    (row.voice ?? voice)?.providerId !== provider);
  const unsupported = needsSpeech && provider === 'browser-voice' && !!language &&
    !/^(en(?:[-_].*)?|english(?:\s.*)?)$/i.test(language.trim());
  const tooLong = media.seconds > 600 || rows.length > 200;
  const cannotDub = wrong || busy || !!missing || tooLong || (!audio && (unavailable || unsupported));
  const patch = (i: number, part: Partial<DubCue>) => edit(rows.map((c, j) => j === i ? { ...c, ...part } : c));
  const save = (vtt: boolean) => download(
    new Blob([subtitles(rows, vtt)], { type: vtt ? 'text/vtt' : 'application/x-subrip' }),
    fileName(media.name + '-' + language, vtt ? 'vtt' : 'srt'),
  );
  const burn = () => job.render((signal, tick) =>
    convert(media, {
      width: media.width, height: media.height, paint: paintCaptions(rows, 1, 0),
      paintTimes: rows.flatMap(row => [row.start, row.end]),
    }, signal, tick),
  );
  const build = async (signal: AbortSignal, tick: (n: number) => void, status: (note:string) => void) => {
    if (audio) return audio.track;
    if (media.seconds > 600 || rows.length > 200) throw Error('Dub up to ten minutes and 200 cues at a time.');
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
        { signal, credentials: source!.credentials, onProgress: progress => status(progress.note || 'Preparing speech…') })).audio);
      status('');
      tick(0.5 * clips.length / rows.length);
    }
    const track = await mixDub(media.seconds, rows, clips, signal);
    signal.throwIfAborted();
    const wav = encodeWav({ samples: track.getChannelData(0), sampleRate: track.sampleRate, durationSec: track.duration });
    setMix({ rows, voice, language, track, wav });
    return track;
  };
  const replace = () => job.render(async (signal, tick, status) => {
    if (!window.VideoEncoder || !window.AudioEncoder) throw Error('Use a browser with WebCodecs support.');
    return dub(media, rows, await build(signal, tick, status), signal, tick, captions);
  });
  return <>
    <div className="tr-end">
      <h3>Review and edit · {rows.length} {rows.length === 1 ? 'cue' : 'cues'}</h3>
      <Button disabled={busy} onClick={() => choose(-1)}>{voice?.name ?? 'Choose dubbing voice'}</Button>
    </div>
    <SetupNotice stage="voice" purpose="Generating speech">You can also attach recordings to every line.</SetupNotice>
    <DataNote stage="voice"/>
    {unavailable && !audio && <Notice tone="warn">A selected voice belongs to another source. Choose a new voice, attach a recording or <a href="#/settings?stage=voice">change your voice source</a>.</Notice>}
    {unsupported && !audio &&
      <Notice tone="warn">Your current voice speaks English. Attach recordings or <a href="#/settings?stage=voice">choose a voice for {language}</a> before you dub.</Notice>}
    <p className="small muted">Set a default voice, override it by cue or attach authorized recordings. Locking a cue protects its text and timing. Long lines speed up to fit. Merging keeps the first voice. Dubbing replaces the entire soundtrack.</p>
    <div className="pg-row">
      {detect.busy ? <><span role="status">{progress}</span><Button onClick={detect.cancel}>Cancel detection</Button></> :
        <Button disabled={busy || wrong || rows.every(r => r.speaker?.trim()) || media.seconds > 60 || media.seconds < .2}
          onClick={() => void detect.run(async ({signal}) => {
            const turns = await findSpeakers(media, signal, report);
            signal.throwIfAborted();
            const next = suggestSpeakers(rows, turns);
            if (!next.some((row,i) => row !== rows[i])) throw Error('No speech matched the unlabeled cues. Check the times or name them by hand.');
            edit(next);
          })}>Find speakers</Button>}
      <small>Suggest up to three speakers in clips up to one minute. First use downloads 6 MB. Your video stays here.{' '}
        <a href={import.meta.env.BASE_URL+'pyannote.LICENSE.txt'} target="_blank" rel="noreferrer">License</a></small>
    </div>
    {detect.error && <Notice tone="danger">{detect.error}</Notice>}
    <p className="small muted">Check each suggestion or enter names yourself. To dub two people at once, add another line at the same time and assign its speaker.</p>
    <datalist id={choices}>{speakers.map(name => <option key={name}>{name}</option>)}</datalist>
    {speakers.length > 0 && <div className="pg-row">
      {speakers.map(name => <Button key={name} disabled={busy || !rows.some(r => r.speaker?.trim() === name && !r.recording)}
        onClick={() => choose(name)}>Set voice for {name}</Button>)}
    </div>}
    <div className="tr-cues">
      {rows.map((row, i) => <article className="tr-cue" key={i}>
        <div className="pg-row">
          <Button onClick={() => seek(row.start)}>Cue {i + 1}</Button>
          {(['start', 'end'] as const).map(k => <label key={k}>
            {k === 'start' ? 'Start' : 'End'} (s){' '}
            <input type="number" min={0} max={media.seconds} step=".001" disabled={busy || row.locked}
              value={Number(row[k].toFixed(3))} onChange={e => patch(i, { [k]: Number(e.target.value) })} />
          </label>)}
          <Button variant="quiet" disabled={busy || row.locked || !!row.recording || !/\S\s+\S/.test(row.text) || row.end - row.start < .2 || rows.length >= 1000} onClick={() => edit(divide(rows, i))}>Split</Button>
          <Button variant="quiet" disabled={busy || row.locked || rows[i+1]?.locked || row.speaker !== rows[i+1]?.speaker || !rows[i+1] || !!row.recording || !!rows[i+1]?.recording || row.end > (rows[i+1]?.start ?? 0)} onClick={() => edit(combine(rows, i))}>Merge next</Button>
        </div>
        <div className="pg-row">
          <Button variant="quiet" aria-label={(row.locked ? 'Unlock' : 'Lock')+' cue '+(i+1)} disabled={busy}
            onClick={() => patch(i,{locked:!row.locked})}>{row.locked ? 'Unlock cue' : 'Lock cue'}</Button>
          <label>Speaker <input className="input" disabled={busy} maxLength={48} placeholder="e.g. Alex" list={choices}
            aria-label={'Speaker for cue '+(i+1)} style={{width:'min(190px,100%)'}} value={row.speaker ?? ''}
            onChange={e => patch(i, { speaker:e.target.value })}/></label>
          <Button disabled={busy || wrong} onClick={() => mark(i)}>{row.face ? 'Review face' : 'Mark face'}</Button>
          <Button disabled={busy || rows.length >= 1000} onClick={() => edit(addDialogue(rows, i))}>Add overlapping line</Button>
          <Button variant="quiet" disabled={busy || row.locked || rows.length === 1}
            onClick={() => {if (confirm('Remove this cue and its recording?')) edit(rows.filter((_,j) => j !== i));}}>Remove cue</Button>
        </div>
        {row.overlap && <small>Possible simultaneous speakers · {row.overlap.join(', ')}</small>}
        <textarea rows={2} className="input" aria-label={'Cue ' + (i+1) + ' text'} dir="auto" value={row.text} disabled={busy || row.locked} onChange={e => patch(i, { text: e.target.value })}/>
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
    {wrong && <Notice tone="danger">Correct missing text and times outside the video.</Notice>}
    <div className="pg-row">
      <Button disabled={wrong} onClick={() => save(false)}>Download SRT</Button>
      <Button disabled={wrong} onClick={() => save(true)}>Download WebVTT</Button>
      <Button disabled={wrong || busy} onClick={() => void burn()}>Burn captions into video</Button>
    </div>
    <label className="pg-check"><input type="checkbox" disabled={busy} checked={captions} onChange={e => update({ captions:e.target.checked })} />Include captions in dubbed video</label>
    {missing > 0 && <p className="small muted">{missing} {missing === 1 ? 'cue needs' : 'cues need'} a voice or recording.</p>}
    {tooLong && <Notice tone="warn">Dubbing works with up to ten minutes and 200 cues. Shorten the video or download the captions.</Notice>}
    <div className="pg-row">
      {prep.busy ? <>
        <span role="status">{progressText(prep.progress, 'Preparing the first line…')}</span>
        <Button onClick={prep.cancel}>Cancel audio</Button>
      </> : <Button disabled={cannotDub || !!audio} onClick={() => prep.run(async ({ signal, onProgress }) => {
        await build(signal, fraction => onProgress({ phase: 'running',
          note: fraction >= .5 ? 'Mixing the recording…' : `Prepared ${Math.round(fraction * 2 * rows.length)} of ${rows.length} lines` }),
          note => onProgress({ phase:'running', note }));
      })}>Preview dub</Button>}
      <Button variant="primary" disabled={cannotDub} onClick={replace}>Dub and export WebM</Button>
    </div>
    {prep.error && <Notice tone="danger">{prep.error}</Notice>}
    {audio && url && <div className="pg-row">
      <audio aria-label="Dub preview" style={{ maxWidth:'100%' }} controls src={url} />
      <a href={url} className="btn" download={fileName(media.name + '-' + language, 'wav')}>Download WAV</a>
    </div>}
    {face !== undefined && rows[face] && <SpeakerFace media={media} row={rows[face]} close={() => mark(undefined)}
      change={point => { patch(face,{face:point}); mark(undefined); }}/>}
    {picking !== null && <VoiceDialog open value={(typeof picking === 'number' ? rows[picking] : rows.find(r => r.speaker?.trim() === picking))?.voice ?? voice}
      onPick={v => {
        if (typeof picking === 'string') edit(assignVoice(rows,picking,v));
        else if (picking === -1) update({voice:v});
        else patch(picking, { voice: v });
        choose(null);
      }}
      onClose={() => choose(null)} />}
    {job.status}
  </>;
}
