import type { VoiceChoice } from '@openheygen/contracts';
import { Play, Pause } from 'lucide-react';
import { useApp } from '../../services.tsx';
import { money } from '../common/format.ts';
import { usePreview } from './preview.ts';

export function PlayVoice({
  voice,
  text = 'Here is a short sample of my voice.',
  language,
  localSample,
  label,
  onChoose,
  className,
}: {
  voice?: VoiceChoice | null;
  text?: string;
  language?: string;
  localSample?: (text:string, signal:AbortSignal, speak:(words:string)=>Promise<Blob>)=>Promise<Blob>;
  label: string;
  className?: string;
  onChoose?: () => void;
}) {
  const app = useApp(),
    preview = usePreview();
  const key = JSON.stringify([voice, text, language]);
  const loading = preview.loading === key;
  const playing = preview.playing === key;
  const action = loading ? 'Cancel sample' : playing ? 'Stop sample' : label;
  const play = () => {
    if (!voice) return onChoose?.();
    const source = app.bound('voice'),
      stage = source?.adapter.voice;
    if (!stage || !source || source.adapter.manifest.id !== voice.providerId) {
      app.toast('Choose a voice from the active source first.');
      return;
    }
    void preview.toggle(key, async (ctx) => {
      if (text.length > stage.maxChars) throw Error('Shorten the sample to '+stage.maxChars+' characters for this voice.');
      const request = { voiceId: voice.voiceId, speed: voice.speed, text, ...(language && {language}) };
      const estimate = stage.estimate(request);
      if (
        (estimate.usd !== 0 || source.adapter.manifest.location === 'remote') &&
        !confirm(`Send this sample to ${source.adapter.manifest.name}? Estimate: ${money(estimate)}`)
      )
        throw Error('Sample cancelled.');
      const speak = async (words:string) =>
        (await stage.speak({...request,text:words}, { credentials: source.credentials, ...ctx })).audio;
      return localSample && voice.providerId==='browser-voice' ? localSample(text,ctx.signal,speak) : speak(text);
    });
  };
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={play}
        disabled={!text.trim() || (!voice && !onChoose)}
        aria-label={action}
        aria-busy={loading}
        title={action}
      >
        {loading ? <i className="pg-spin" /> : playing ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
      </button>
      {preview.error ? (
        <span role="alert" className="small">
          {preview.error}
        </span>
      ) : null}
    </>
  );
}
