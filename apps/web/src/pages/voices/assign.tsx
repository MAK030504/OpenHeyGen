import { useApp, useCollection } from '../../services.tsx';
import type { Avatar, Voice, VoiceChoice } from '@openheygen/contracts';
import { checkPermission, hasConsent } from '@openheygen/studio-core';
import { useRef, useState } from 'react';
import { searchPeople } from '../avatars/library.tsx';
import { voiceChoice } from '../common/sources.tsx';
import { PlayVoice } from './sample.tsx';

export function AvatarVoices({ voices, provider, query, onMark }: { voices: Voice[]; provider: string; query: string; onMark?: (v: VoiceChoice) => void }) {
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const { store, toast } = useApp();
  const writes = useRef(Promise.resolve());
  const [busy, setBusy] = useState(false);
  // Blurring the description and changing the selection can happen in one click.
  function save(avatar: Avatar, patch: Partial<Pick<Avatar, 'voice' | 'voiceDescription'>>, failed?: () => void) {
    writes.current = writes.current.then(async () => {
      await checkPermission(store, avatar);
      const current = await store.avatars.get(avatar.id);
      if (!current || !hasConsent(current) || current.photoAssetId !== avatar.photoAssetId ||
          current.consent.attestedAt !== avatar.consent.attestedAt) {
        throw Error('The presenter or its permission changed.');
      }
      await store.avatars.put({ ...current, ...patch });
    }).catch(() => {
      failed?.();
      toast('Could not save the voice preferences. Check this avatar’s permission and browser storage, then try again.');
    });
    return writes.current;
  }
  if (!avatars.length)
    return (
      <p>
        Save a presenter before assigning a voice. <a href="#/avatars?new=1">Add an avatar</a>
      </p>
    );
  const text = query.trim().toLowerCase();
  const shown = [...new Set([...searchPeople(avatars, query), ...avatars.filter(a => a.voiceDescription?.toLowerCase().includes(text))])];
  if (!shown.length) return <p>No avatars or assigned voices match this search.</p>;
  return (
    <div className="pg-stack">
      {shown.map((a) => {
        const available = a.voice?.providerId === provider && voices.some(v => v.id === a.voice?.voiceId);
        return (
        <div key={a.id} className="card pg-panel">
          <label>
            Voice for {a.name}
            <select
              className="input"
              disabled={busy || (!voices.length && !a.voice)}
              value={a.voice ? available ? a.voice.voiceId : 'unavailable' : ''}
              onChange={(e) => {
                const choice = voices.find((v) => v.id === e.target.value);
                setBusy(true);
                void save(a, { voice: choice ? voiceChoice(provider, choice) : null }).finally(() => setBusy(false));
              }}
            >
              <option value="">No assigned voice</option>
              {a.voice && !available && <option value="unavailable" disabled>{a.voice.name} · unavailable from this source</option>}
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
                const input = e.currentTarget;
                const voiceDescription = input.value.trim();
                if (voiceDescription !== (a.voiceDescription ?? '')) save(a, { voiceDescription }, () => {
                  if (input.value.trim() === voiceDescription) input.value = a.voiceDescription ?? '';
                });
              }}
            />
          </label>
          {a.voice ? (
            <div className="pg-row">
              {available ? <PlayVoice voice={a.voice} label={`Preview ${a.voice.name}`} /> :
                <a href="#/settings?stage=voice">Check voice source</a>}
              {a.voice.name}
              {onMark && available ? (
                <button type="button" className="btn" onClick={() => onMark(a.voice!)}>
                  Choose
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      );})}
    </div>
  );
}
