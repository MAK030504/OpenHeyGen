import type { Avatar } from '@openheygen/contracts';
import { RefreshCw, UserRound } from 'lucide-react';
import { useState } from 'react';
import { MatchDialog } from './match-dialog.tsx';
import type { VoiceMatch } from './match.ts';

interface Props {
  avatars: Avatar[];
  match: VoiceMatch | null;
  hasRecent: boolean;
  onMatch: (next: VoiceMatch | null) => void;
  reload: () => void;
}

export function MatchHeader({ avatars, match, hasRecent, onMatch, reload }: Props) {
  const [open, setOpen] = useState(false);
  const avatar = avatars.find((a) => a.id === match?.avatarId);
  return <>
    <header>
      <div>
        <h2>{avatar ? `Matches for ${avatar.name}` : hasRecent ? 'Used before' : 'Voice library'}</h2>
        <p>{match?.description ?? (hasRecent ? 'Voices from your projects, newest first.' : 'Voices you use will be listed here first.')}</p>
      </div>
      <button type="button" className="vo-link" onClick={() => setOpen(true)}>
        <UserRound size={14} aria-hidden="true" />{match ? 'Edit match' : 'Match an avatar'}
      </button>
      {match ? <button type="button" className="vo-link" onClick={() => onMatch(null)}>Clear match</button> : null}
      <button type="button" className="vo-link" onClick={reload}>
        <RefreshCw size={14} aria-hidden="true" />Refresh
      </button>
    </header>
    {open ? <MatchDialog avatars={avatars} value={match} onClose={() => setOpen(false)}
      onApply={(next) => { onMatch(next); setOpen(false); }} /> : null}
  </>;
}
