import { useAssetUrl, useCollection } from '../../services.tsx';
import { hasConsent } from '@openheygen/studio-core';
import { UserRound } from 'lucide-react';

export function AvatarSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const avatars = useCollection('avatars');
  const url = useAssetUrl(avatars?.find((a) => a.id === value && hasConsent(a))?.photoAssetId);
  if (avatars && !avatars.length) return <a className="btn pg-chip" href="#/avatars?new=1"><UserRound size={16} />Add an avatar</a>;
  return <label className="pg-chip pg-chip-select"><span className="sr-only">Avatar</span>{url ? <img src={url} alt="" /> : <UserRound size={16} aria-hidden="true" />}
    <select value={value} onChange={(e) => onChange(e.target.value)}><option value="">No avatar yet</option>{avatars?.map((a) => <option key={a.id} value={a.id} disabled={!hasConsent(a)}>{a.name}{hasConsent(a) ? '' : ' (needs confirmation)'}</option>)}</select></label>;
}
