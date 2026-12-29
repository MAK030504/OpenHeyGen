/** The window that adds an avatar. The first tab holds the person's own, the second is for a shared collection. */
import type { Avatar } from '@openheygen/contracts';
import { Modal } from '@openheygen/ui-theme';
import { hasConsent } from '@openheygen/studio-core';
import { Favorite, searchPeople, useFavorites } from '../avatars/library.tsx';
import { Check, LayoutGrid, List, Search, UserRound, UserRoundPlus } from 'lucide-react';
import { useState } from 'react';
import { useAssetUrl } from '../../services.tsx';
import { PublicAvatars } from '../avatars/public.tsx';
import { Switch } from '../creative/drop.tsx';
import './choose.css';

export function AvatarPhoto({ assetId }: { assetId: string | undefined }) { const url = useAssetUrl(assetId); return url ? <img src={url} alt="" /> : <UserRound size={20} aria-hidden="true" />; }
const TABS = ['My Avatars', 'Public Avatars'];

export function ChooseAvatar({ open, onClose, avatars, used, onPick, onNone, wide, initialPublic }: { initialPublic?: boolean; wide?: boolean; /** Goes back to no choice. */ onNone?: () => void; open: boolean; onClose: () => void; avatars: Avatar[]; used: string[]; onPick: (id: string) => void }) {
  const [tab, setTab] = useState(initialPublic ? 1 : 0); const [view, setView] = useState<'Grid' | 'List'>('Grid'); const [find, setFind] = useState(''); const favorites = useFavorites();
  const shown = tab ? [] : searchPeople(avatars, find).filter(favorites.matches);
  return <Modal title="Choose Avatar" open={open} onClose={onClose} width={wide ? 1080 : 920} bare><div className={`cw ${wide ? 'cw-wide ag-list' : ''}`}>
    <h2>Choose Avatar</h2>
    <div className="cw-bar"><div className="cw-tabs" role="group" aria-label="Whose avatars">{TABS.map((t, i) => <button key={t} type="button" data-focus={i === tab || undefined} aria-pressed={i === tab} onClick={() => setTab(i)}>{t}</button>)}</div>
      {onNone ? <button type="button" className="cw-auto" onClick={onNone}>Back to Auto</button> : null}<Switch label="View" className="dr-small" value={view} onChange={setView} options={[{ value: 'Grid', label: 'Grid', icon: LayoutGrid }, { value: 'List', label: 'List', icon: List }]} /><a className="cw-new" href="#/avatars?new=1"><UserRoundPlus size={16} aria-hidden="true" />Add a portrait</a></div>
    {tab ? <PublicAvatars list={view==='List'} onPick={onPick} used={used}/> : <><div className="cw-row"><label className="cw-find"><Search size={16} aria-hidden="true" /><input aria-label="Search avatars" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} /></label>{favorites.filter}</div>

    {shown.length ? <ul className={view === 'List' ? 'cw-list' : ''}>{shown.map((a) => <li key={a.id}><button type="button" disabled={used.includes(a.id) || !hasConsent(a)} onClick={() => onPick(a.id)}><span><AvatarPhoto assetId={a.photoAssetId} /></span><b>{a.name}</b>{used.includes(a.id) ? <small><Check size={14} aria-hidden="true" />Added</small> : null}</button><Favorite person={a} /></li>)}</ul>
      : <div className="cw-none"><UserRound size={28}/><b>{avatars.length?'No avatar has this name':'No avatar yet'}</b><p>Try Public Avatars or create one from a photo.</p></div>}</>}
  </div></Modal>;
}
