import { checkPermission, hasConsent } from '@openheygen/studio-core';
import { useApp, useCollection } from '../../services.tsx';
import type { Avatar, Voice, VoiceChoice } from '@openheygen/contracts';
import { useRef, useState } from 'react';
import { voiceChoice } from '../common/sources.tsx';
import { PlayVoice } from './sample.tsx';

export function AvatarVoices({ voices, provider, onMark, query }: { query: string; voices: Voice[]; provider: string; onMark?: (v: VoiceChoice) => void }) {
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const { store, toast } = useApp();
  const [busy, setBusy] = useState(false);
  // A preference can blur just before the selector changes. Apply both in order to the latest record.
  const pending = useRef(Promise.resolve());
  const save = (avatar: Avatar, fields: Pick<Avatar, 'voice' | 'voiceDescription'>) => {
    pending.current = pending.current.then(async () => {
      await checkPermission(store, avatar);
      const current = await store.avatars.get(avatar.id);
      if (!current || !hasConsent(current) || current.consent.attestedAt !== avatar.consent.attestedAt || current.photoAssetId !== avatar.photoAssetId)
        throw Error('Permission changed.');
      await store.avatars.put({ ...current, ...fields });
    }).catch(() => { toast('Could not save this choice. Check permissions and storage, then try again.'); });
    return pending.current;
  };
  if (!avatars.length)
    return (
      <p>
        Save a presenter before assigning a voice. <a href="#/avatars?new=1">Add an avatar</a>
      </p>
    );
  const shown = avatars.filter(a=>[a.name,a.voice?.name,a.voiceDescription].some(s=>s?.toLowerCase().includes(query.trim().toLowerCase())));
  if (!shown.length) return <p>No avatars match. Try another name.</p>;
  return (
    <div className="pg-stack">
      {shown.map((a) => (
        <div key={a.id} className="card pg-panel">
          <label>
            Voice for {a.name}
            <select
              className="input"
              disabled={busy || !voices.length}
              value={a.voice?.providerId === provider ? a.voice.voiceId : ''}
              onChange={(e) => {
                const choice = voices.find((v) => v.id === e.target.value);
                setBusy(true);
                void save(a, { voice: choice ? voiceChoice(provider, choice) : null })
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
                if (voiceDescription !== (a.voiceDescription ?? '')) void save(a, { voiceDescription });
              }}
            />
          </label>
          {a.voice ? (
            <div className="pg-row">
              {a.voice.providerId === provider && voices.some(v=>v.id===a.voice?.voiceId)
                ? <PlayVoice voice={a.voice} label={`Preview ${a.voice.name}`} />
                : <a href="#/settings?stage=voice">Reconnect this voice</a>}
              {a.voice.name}
              {onMark && a.voice.providerId === provider && voices.some(v=>v.id===a.voice?.voiceId) ? (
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
