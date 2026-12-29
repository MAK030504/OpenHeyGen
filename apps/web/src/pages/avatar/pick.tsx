import { hasConsent } from '@openheygen/studio-core';
import { searchPeople, useFavorites } from '../avatars/library.tsx';
import { SearchBox } from '../common/ui.tsx';
import type { Avatar } from '@openheygen/contracts';
import { Modal } from '@openheygen/ui-theme';
import { CircleUserRound, Image, LayoutGrid, List, Plus, Search, TriangleAlert, UserRoundPlus, X } from 'lucide-react';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { Switch } from '../../modules/common/parts.tsx';
import { useAssetUrl } from '../../services.tsx';
import { PublicAvatars } from '../avatars/public.tsx';
import { Photo } from '../apps/photo.tsx';
import { CreateAvatar } from '../avatars/create-avatar.tsx';
import { Pick, Row } from '../home/pick.tsx';

function Face({ avatar }: { avatar: Avatar }) { const url = useAssetUrl(avatar.photoAssetId); return url ? <img src={url} alt="" /> : null; }

const VIEWS = [{ value: 'grid' as const, text: <><LayoutGrid size={14} aria-hidden="true" />Grid</> }, { value: 'list' as const, text: <><List size={14} aria-hidden="true" />List</> }];
export type AvatarWindow = 'pick' | 'new';
/** The plus tile and, beside it, the avatar the video starts with. */
export function AvatarTiles({ chosen, onOpen, onRemove, onMedia }: { onMedia: () => void; chosen: Avatar | null; onOpen: (w: AvatarWindow) => void; onRemove: () => void }) {
  return <div className="av-tiles">
    <Pick label="Add an avatar or a file" className="av-add" width={182} place="over" look="av-plus" trigger={<Plus size={20} aria-hidden="true" />}>{(close) => <>
      <Row icon={<CircleUserRound size={16} aria-hidden="true" />} title="Avatar" onClick={() => { close(); onOpen('pick'); }} /><Row icon={<Image size={16} aria-hidden="true" />} title="Media" onClick={() => { close(); onMedia(); }} /></>}</Pick>
    {chosen ? <div className="av-face" data-tip={chosen.name} data-look="name"><Face avatar={chosen} /><span className="sr-only">{chosen.name} is the avatar</span><button type="button" aria-label={`Remove ${chosen.name}`} onClick={onRemove}><X size={10} aria-hidden="true" /></button></div> : null}</div>;
}
/** The windows behind the tiles. A new avatar is a form of its own, so these must stay outside the form with the tiles. */
export function AvatarWindows({ avatars, chosen, open, onOpen, onPick }: { avatars: Avatar[] | undefined; chosen: Avatar | null; open: AvatarWindow | null; onOpen: Dispatch<SetStateAction<AvatarWindow | null>>; onPick: (id: string) => void }) {
  const [mine, setMine] = useState(true); const [view, setView] = useState<'grid' | 'list'>('grid'); const pick = (id: string) => { onPick(id); onOpen(null); };
  const [query, setQuery] = useState('');
  const favorites = useFavorites();
  const shown = searchPeople(avatars ?? [], query).filter(favorites.matches);
  // Closing one can report itself after the next one is open.
  const closed = (w: AvatarWindow) => () => onOpen((now) => (now === w ? null : now));
  return <><Modal title="Choose Avatar" open={open === 'pick'} onClose={closed('pick')} width={920}><div className="av-window">
      <div className="av-tabs"><button type="button" aria-pressed={mine} onClick={() => setMine(true)}>My Avatars</button><button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>Public Avatars</button><i />{mine ? null : <Switch label="View" className="md-switch-s av-view" value={view} onChange={setView} options={VIEWS} />}{mine && !avatars?.length ? null : <button type="button" className="av-make" onClick={() => onOpen('new')}><UserRoundPlus size={14} aria-hidden="true" />Add a portrait</button>}</div>
      {!mine ? <div className="cw" style={{height:'min(50vh,460px)',padding:0}}><PublicAvatars list={view==='list'} onPick={pick}/></div>
        : avatars?.length ? <><div className="pg-row"><SearchBox label="Search avatars" value={query} onChange={setQuery} />{favorites.filter}</div>
          {!shown.length && <p>No avatars match.</p>}
          <ul className="av-choose">{shown.map((a) => { const allowed = hasConsent(a); return <li key={a.id}><button type="button" aria-pressed={a.id === chosen?.id} disabled={!allowed} onClick={() => pick(a.id)}><i><Face avatar={a} />{allowed ? null : <TriangleAlert size={18} aria-hidden="true" />}</i><b title={a.name}>{a.name}</b>{allowed ? null : <small>Needs confirmation</small>}</button></li>; })}</ul>
          {avatars.some((a) => !hasConsent(a)) ? <p className="small muted">Avatars with a warning sign need your confirmation first. <a href="#/avatars">Open Avatars</a></p> : null}</>
        : <div className="av-first"><div className="av-fan" aria-hidden="true"><i /><i><Photo of="maker" /></i><i><Photo of="coffee" /></i><i><Photo of="maker" /></i><i><Photo of="presenter" /></i></div><h3>Make your first avatar</h3><p>One clear photo is enough. Use it in every video, with the voice and the words that you choose, any time you like.</p><button type="button" className="btn btn-primary" onClick={() => onOpen('new')}>Add a portrait</button></div>}
    </div></Modal>
    <Modal title="New avatar" open={open === 'new'} onClose={closed('new')} width={1012} bare><CreateAvatar onSaved={(a) => pick(a.id)} /></Modal>
  </>;
}
