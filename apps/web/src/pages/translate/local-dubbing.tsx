import { useEffect, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { ModuleSetup, runModule } from '../../lib/local-module.tsx';
import type { Media } from '../../modules/common/files.tsx';
import { extractSpeech, toCues, type SpeechPart } from '../common/transcribe.ts';
import { progressText, useTask } from '../common/use-task.ts';
import { pronunciations } from '../glossary/apply.ts';
import { termStore } from '../glossary/terms.ts';
import { matchesSample, voiceSample, type DubCue, type DubOptions } from './dubbing.ts';

const languages: Record<string,string> = {
  Arabic:'ar', Bengali:'bn', 'Chinese (Simplified)':'zh', 'Chinese (Traditional)':'zh', Dutch:'nl',
  English:'en', French:'fr', German:'de', Hindi:'hi', Indonesian:'id', Italian:'it', Japanese:'ja',
  Korean:'ko', Persian:'fa', Polish:'pl', 'Portuguese (Brazil)':'pt', Russian:'ru', Spanish:'es',
  Swahili:'sw', Thai:'th', Turkish:'tr', Ukrainian:'uk', Urdu:'ur', Vietnamese:'vi',
};
const spoken = new Set(['en','zh','ja','ko','de','fr','ru','pt','es','it']);
const speaker = (cue: DubCue) => cue.speaker?.trim() || '';
const needsTake = (cue: DubCue) => !cue.recording && !cue.voice;
const maxBytes = 96 * 1024 ** 2;
const badArchive = 'Some recordings could not be read. Try a shorter clip.';

async function attachRecordings(rows: DubCue[], blob: Blob | undefined, signal: AbortSignal) {
  if (!blob || blob.size > maxBytes || blob.type !== 'application/zip') throw Error(badArchive);
  const { unzipSync } = await import('fflate');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  signal.throwIfAborted();
  const expected = new Set(rows.flatMap((row, i) => needsTake(row) ? ['take-' + i + '.wav'] : []));
  let total = 0;
  // The paired runner sends stored PCM WAVs only. Reject duplicates, arbitrary
  // paths and compressed entries before fflate allocates any output buffer.
  let files: ReturnType<typeof unzipSync>;
  try {
    files = unzipSync(bytes, { filter: file => {
      total += file.originalSize;
      if (!expected.delete(file.name) || file.compression !== 0 || file.size !== file.originalSize ||
          file.size < 44 || file.size > 3 * 1024 ** 2 || total > maxBytes) throw Error(badArchive);
      return true;
    } });
  } catch { throw Error(badArchive); }
  if (expected.size) throw Error(badArchive);
  return rows.map((row, index) => {
    if (!needsTake(row)) return row;
    const wav = files['take-' + index + '.wav'];
    if (!wav || String.fromCharCode(...wav.subarray(0,4)) !== 'RIFF' ||
        String.fromCharCode(...wav.subarray(8,12)) !== 'WAVE') throw Error(badArchive);
    const recording = new File([new Uint8Array(wav)], 'Dub ' + (index + 1) + '.wav', { type:'audio/wav' });
    return { ...row, recording, generated: true };
  });
}

type Props = {
  media: Media;
  original: string;
  source: DubCue[];
  target: string;
  rows: DubCue[];
  options?: DubOptions;
  setOptions: (options: DubOptions) => void;
  edit: (rows: DubCue[]) => void;
  transcript: (words: SpeechPart[], language: string, rows: DubCue[], aligned: boolean) => void;
  seek: (seconds: number, end: number) => void;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
};

export default function LocalDubbing({media, original, source, target, rows, options, setOptions, edit,
  transcript, seek, disabled, onBusy}: Props) {
  const task = useTask();
  const [ready, setReady] = useState(false);
  useEffect(() => { onBusy(task.busy); }, [task.busy, onBusy]);
  useEffect(() => () => onBusy(false), [onBusy]);
  const busy = task.busy || disabled;
  const canSpeak = spoken.has(languages[target] ?? '');
  const samples = options?.samples ?? {};
  const voices = [...new Set(rows.filter(needsTake).map(speaker))];
  const references = source.flatMap((cue, index) => {
    const {start, end, text, speaker} = voiceSample(cue);
    const duration = Math.min(media.seconds,end) - start;
    return duration >= 1.2 - 1e-6 && duration <= 12 + 1e-6 && start >= 0 &&
      end <= media.seconds + .15 && text.trim() && text.length <= 500
      ? [{ start, end, text, index, speaker }] : [];
  });
  const selected = voices.map(name => {
    const sample = Object.hasOwn(samples,name) ? samples[name] : undefined;
    return sample && references.find(ref => matchesSample(ref, sample));
  });
  const missing = selected.some(ref => !ref);
  const audio = async (signal: AbortSignal, progress: (text: string) => void) => {
    progress('Reading the original soundtrack…');
    const samples = await extractSpeech(media, signal);
    signal.throwIfAborted();
    return {'speech.f32': new Blob([samples.buffer])};
  };
  const transcribe = () => {
    if (busy || !ready) return;
    if (!confirm('Send the soundtrack to your paired computer for transcription?' +
      (source.length ? ' This replaces your transcript, translations and recordings. You can undo this change.' : ''))) return;
    void task.run(async ({signal, onProgress}) => {
      const progress = (note: string) => onProgress({phase:'running', note});
      const {meta} = await runModule('dubbing', {action:'transcribe', language: languages[original]},
        {files:await audio(signal, progress), signal, progress});
      signal.throwIfAborted();
      const code = meta?.language;
      const parts = meta?.words;
      if (typeof code !== 'string' || !/^[a-z]{2,3}$/.test(code) || !Array.isArray(parts) ||
          !parts.length || parts.length > 20000 || parts.some(p => typeof p?.text !== 'string' ||
            !Array.isArray(p.timestamp) || p.timestamp.length !== 2 || !p.timestamp.every(Number.isFinite)))
        throw Error('The transcript could not be read. Try another clip or import subtitles.');
      const label = original || Object.keys(languages).find(k => languages[k] === code)
        || new Intl.DisplayNames(['en'],{type:'language'}).of(code) || code;
      const cues = toCues(parts,media.seconds);
      if (!cues.length || cues.length > 1000) throw Error('Use a shorter clip with clear speech.');
      transcript(parts, label, cues, meta?.aligned === true);
    });
  };
  const record = () => {
    if (!target || !canSpeak || missing || !voices.length || !ready || busy) return;
    const count = rows.filter(needsTake).length;
    if (!confirm('I have explicit permission from every speaker in the selected samples to clone their voice for this ' +
      target + ' dub. Send the soundtrack, sample text and ' + count + ' reviewed ' + (count === 1 ? 'line' : 'lines') +
      ' to my paired computer and create the recordings?')) return;
    void task.run(async ({signal, onProgress}) => {
      const progress = (note: string) => onProgress({phase:'running', note});
      const say = pronunciations(termStore.get(),target);
      const lines = rows.flatMap((row,index) => needsTake(row) ? [{
        start:row.start, end:row.end, text:row.locked ? row.text : say(row.text),
        index, reference:voices.indexOf(speaker(row)),
      }] : []).sort((a,b) => a.start - b.start);
      for (const line of lines) {
        if (!line.text.trim() || line.text.length > 500 || !(line.start >= 0 && line.start < media.seconds &&
            line.end > line.start && line.end <= media.seconds + .15))
          throw Error('Check the times and enter 1 to 500 characters for cue ' + (line.index + 1) + '.');
      }
      const {blob} = await runModule('dubbing', {
        action:'speak', language:languages[target], consent:true, lines,
        references:selected.map(ref => ({start:ref!.start, end:ref!.end, text:ref!.text})),
      }, {files:await audio(signal, progress), signal, progress});
      const updated = await attachRecordings(rows,blob,signal);
      signal.throwIfAborted();
      edit(updated);
    });
  };
  return <>
      <p className="small">Transcribe a clip, translate the lines, then choose a clear sample of each speaker.
        The soundtrack and selected lines go to your paired computer. Each speaker must agree to voice cloning.</p>
      <p className="small muted">To use your own provider instead, <a href="#/settings?stage=translate">set up translation</a> or{' '}
        <a href="#/settings?stage=voice">choose a voice source</a>.</p>
      {media.seconds > 600 ? <Notice tone="warn">Choose a clip up to ten minutes for this tool.</Notice> : <>
        {(!target || (canSpeak && voices.length > 0 && rows.length <= 200)) &&
          <ModuleSetup id="dubbing" onReady={setReady} disabled={busy}/>}
        {ready && !target && <>
          <Button disabled={busy} onClick={transcribe}>Transcribe on paired computer</Button>
          <p className="small muted">English gets a second pass to refine word timing. You can also import a transcript.
            {source.length > 0 && ' Choose a translation above or make a manual translation below to record the dub.'}</p>
        </>}
        {target && (!canSpeak ? <p className="small">
          Original voices support Chinese, English, French, German, Italian, Japanese, Korean, Portuguese, Russian and Spanish.
          For {target}, <a href="#/settings?stage=voice">connect a voice source</a> or attach recordings.
        </p> : rows.length > 200 ? <p>Split the script into clips with up to 200 lines.</p> :
          !voices.length ? <p role="status">Each line has a voice or recording. Preview your dub below.
            Remove a recording or individual voice to generate that line again.</p> : !ready ? null : <>
            <p className="small">Choose a sample where only that speaker is talking. Check that the words match the audio.
              Existing recordings and individual voice choices stay. Name speakers in the review to give them different voices.</p>
            {!references.length ? <Notice tone="warn">In Original, choose or merge lines to make a clear sample
              between 1.2 and 12 seconds long. Check that the text matches the audio.</Notice> :
              voices.map((name, i) => <div className="pg-row" key={name}>
                <label className="field" style={{minWidth:0, flex:'1 1 220px', overflowWrap:'anywhere'}}>Original sample for {name || 'unnamed lines'}
                  <select className="input" disabled={busy} value={selected[i]?.index ?? ''} onChange={e =>
                    setOptions({...options,samples:{...samples,[name]:voiceSample(source[Number(e.target.value)]!)}})}>
                    <option value="" disabled>Choose a line…</option>
                    {references.map(ref => <option key={ref.index} value={ref.index}>
                      {ref.index + 1} · {ref.speaker && ref.speaker + ' · '}{ref.text.slice(0,72)}
                    </option>)}
                  </select>
                  {selected[i] && <small dir="auto">{selected[i]?.text}</small>}
                  {!selected[i] && Object.hasOwn(samples,name) && <small>The original line changed. Choose a new sample.</small>}
                </label>
                <Button disabled={busy || !selected[i]} onClick={() => seek(selected[i]!.start, selected[i]!.end)}>Play sample</Button>
              </div>)}
            {references.length > 0 && <Button variant="primary" disabled={busy || missing} onClick={record}>Record {target} lines</Button>}
          </>)}
      </>}
    {task.busy && <div className="pg-row"><span role="status">{progressText(task.progress,'Starting…')}</span>
      <Button onClick={task.cancel}>Cancel</Button></div>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </>;
}
