import { useApp, useCollection } from '../../services.tsx';
import type { Voice, VoiceChoice } from '@openheygen/contracts';
import { useState } from 'react';
import { voiceChoice } from '../common/sources.tsx';
import { PlayVoice } from './sample.tsx';

export function AvatarVoices({ voices, provider, onMark }: { voices: Voice[]; provider: string; onMark?: (v: VoiceChoice) => void }) {
  const avatars = useCollection('avatars')?.filter((a) => a.consent.attestedAt) ?? [];
  const { store, toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!avatars.length)
    return (
      <p>
        Save a presenter before assigning a voice. <a href="#/avatars?new=1">Add an avatar</a>
      </p>
    );
  return (
    <div className="pg-stack">
      {avatars.map((a) => (
        <div key={a.id} className="card pg-panel">
          <label>
            Voice for {a.name}
            <select
              className="input"
              disabled={busy}
              value={a.voice?.providerId === provider ? a.voice.voiceId : ''}
              onChange={(e) => {
                const choice = voices.find((v) => v.id === e.target.value);
                setBusy(true);
                void store.avatars
                  .put({ ...a, voice: choice ? voiceChoice(provider, choice) : null })
                  .catch(() => toast('Could not save this voice.'))
                  .finally(() => setBusy(false));
              }}
            >
              <option value="">No assigned voice</option>
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Voice preferences
            <input
              className="input"
              placeholder="Warm, storytelling, English"
              defaultValue={a.voiceDescription}
              maxLength={300}
              onBlur={(e) => {
                const voiceDescription = e.target.value.trim();
                void store.avatars
                  .get(a.id)
                  .then((current) => current && store.avatars.put({ ...current, voiceDescription }))
                  .catch(() => toast('Could not save the description.'));
              }}
            />
          </label>
          {a.voice ? (
            <div className="pg-row">
              <PlayVoice voice={a.voice} label={`Preview ${a.voice.name}`} />
              {a.voice.name}
              {onMark && a.voice.providerId === provider ? (
                <button type="button" className="btn" onClick={() => onMark(a.voice!)}>
                  Choose
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
