import type { VoiceChoice } from '@openheygen/contracts';
import { Play, Pause } from 'lucide-react';
import { useEffect } from 'react';
import { directionIssue, narration, voiceSourceKey } from '../../lib/voice/narrate.ts';
import { watchVoiceWithdrawals } from '../../lib/voice/withdrawal.ts';
import { useApp } from '../../services.tsx';
import { money } from '../common/format.ts';
import { usePreview } from './preview.ts';

export function PlayVoice({
  voice,
  text = 'Here is a short sample of my voice.',
  label,
  onChoose,
  enhance = false,
  className,
}: {
  voice?: VoiceChoice | null;
  text?: string;
  label: string;
  className?: string;
  enhance?: boolean;
  onChoose?: () => void;
}) {
  const app = useApp(),
    preview = usePreview();
  const source = app.bound('voice');
  const key = JSON.stringify([voiceSourceKey(source), voice, text, enhance]);
  const busy = preview.loading === key;
  useEffect(() => preview.stop, [key, preview.stop]);
  useEffect(() => {
    if (!voice || !source?.adapter.voice?.lab?.isRevoked) return;
    return watchVoiceWithdrawals(voice.providerId, id => {
      if (voice.voiceId === id) preview.clear();
    });
  }, [voice?.providerId, voice?.voiceId, source?.adapter, preview.clear]);
  const play = () => {
    if (!voice) return onChoose?.();
    const stage = source?.adapter.voice;
    if (!stage || !source || source.adapter.manifest.id !== voice.providerId) {
      app.toast('Choose a voice from the active source first.');
      return;
    }
    const issue = directionIssue(source, voice);
    if (issue) {
      preview.clear();
      app.toast(issue);
      return;
    }
    void preview.toggle(key, async (ctx) => {
      const { estimate, count, make } = narration(stage, voice, text);
      if (
        (estimate.usd !== 0 || source.adapter.manifest.location === 'remote') &&
        !confirm(`Send this sample to ${source.adapter.manifest.name} in ${count} ${count === 1 ? 'part' : 'parts'}? Estimated cost is ${money(estimate)}`)
      )
        throw Error('Sample cancelled.');
      return make({ credentials: source.credentials, ...ctx }, { enhance, volume: voice.volume });
    });
  };
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={play}
        disabled={!text.trim() || (!voice && !onChoose)}
        aria-busy={busy}
        aria-label={busy ? 'Cancel ' + label : preview.playing === key ? 'Stop ' + label : label}
        title={busy ? 'Cancel sample' : label}
      >
        {busy ? <i className="pg-spin" /> : preview.playing === key ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
      </button>
      {busy && <span role="status" className="small">{preview.progress?.note || 'Preparing a sample…'}</span>}
      {preview.error ? (
        <span role="alert" className="small">
          {preview.error}
        </span>
      ) : null}
    </>
  );
}
