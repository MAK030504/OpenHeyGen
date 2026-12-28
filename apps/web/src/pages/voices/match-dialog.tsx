import type { Avatar } from '@openheygen/contracts';
import { Button, Modal } from '@openheygen/ui-theme';
import { useState } from 'react';
import { preferences, type VoiceMatch } from './match.ts';

interface Props {
  avatars: Avatar[];
  value: VoiceMatch | null;
  onApply: (match: VoiceMatch) => void;
  onClose: () => void;
}

export function MatchDialog({ avatars, value, onApply, onClose }: Props) {
  const [avatarId, setAvatarId] = useState(value?.avatarId ?? (avatars.length === 1 ? avatars[0]!.id : ''));
  const [descriptions, setDescriptions] = useState(() => new Map(value ? [[value.avatarId, value.description]] : []));
  const description = descriptions.get(avatarId) ?? '';
  const ready = avatars.some((a) => a.id === avatarId) && preferences(description).length > 0;

  return <Modal title="Match an avatar" open onClose={onClose} width={460}>
    {avatars.length ? <form className="vo-match-form" onSubmit={(e) => {
      e.preventDefault();
      if (ready) onApply({ avatarId, description: description.trim() });
    }}>
      <label className="field">
        <span>Avatar</span>
        <select className="input" data-focus value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
          <option value="">Choose an avatar</option>
          {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span>How should this presenter sound?</span>
        <textarea className="input" rows={3} maxLength={160} value={description} disabled={!avatarId}
          placeholder="Calm, warm, English"
          onChange={(e) => setDescriptions(new Map(descriptions).set(avatarId, e.target.value))} />
      </label>
      <p className="small muted">Your browser compares these words with the voice list. It never reads the photo.</p>
      {description.trim() && !ready ? <p role="status">Try a language or a word like “warm”.</p> : null}
      <div className="vo-match-actions">
        <Button type="button" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!ready}>Find voices</Button>
      </div>
    </form> : <>
      <p>Save an avatar and confirm permission to use its photo first.</p>
      <a className="btn" href="#/avatars">Go to Avatars</a>
    </>}
  </Modal>;
}
