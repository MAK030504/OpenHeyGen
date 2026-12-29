import { hasConsent } from '@openheygen/studio-core';
import { people, publicPortrait, saveIllustration } from './illustration.ts';
export { publicPortrait } from './illustration.ts';
import { Notice } from '@openheygen/ui-theme';
import { useMemo, useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import '../batch/choose.css';
import { Favorite, searchPeople, useFavorites } from './library.tsx';
import { StarterPortrait } from './starter-portrait.tsx';
import { starters, type Starter } from './starters.ts';

export function PublicAvatars({ list, onPick, used = [] }: { list: boolean; onPick: (id: string) => void; used?: string[] }) {
  const task = useTask(),
    { store } = useApp();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const avatars = useCollection('avatars');
  const [asking, ask] = useState<Starter>();
  const saved = new Set(avatars?.map(avatar => avatar.id));
  const drawn = useMemo(() => people.map((name) => ({ name, src: publicPortrait(name), id: 'illustrated-' + name, starter: undefined })), []);
  // A saved photo presenter keeps its own ID, so favorites and the Selected filter follow that copy.
  const portraits = [...starters.map((starter) => ({
    name: starter.name, src: starter.photo, starter,
    id: avatars?.find((avatar) => avatar.starterId === starter.id && hasConsent(avatar))?.id ?? 'starter-' + starter.id,
  })), ...drawn];
  const select = (person: (typeof portraits)[number]) => {
    if (person.starter) {
      if (saved.has(person.id)) onPick(person.id);
      else ask(person.starter);
      return;
    }
    void task.run(async ({ signal }) => {
      onPick(await saveIllustration(store, person.name, signal));
    });
  };
  const favorites = useFavorites();
  const shown = searchPeople(portraits, query).filter(
    (p) => favorites.matches(p) && (group === 'All' || (group === 'Photos' ? p.starter : group === 'Illustrations' ? !p.starter : (group === 'Saved' ? saved.has(p.id) :
      group === 'Selected' ? used.includes(p.id) : !saved.has(p.id)))),
  );
  return (
    <>
      <div className="cw-row">
        <label className="cw-find">
          <input
            aria-label="Search public avatars"
            type="search"
            placeholder="Search presenters"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className="input"
          style={{ width: 'auto' }}
          aria-label="Filter presenters"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option>All</option>
          <option>Photos</option>
          <option>Illustrations</option>
          <option value="Available">New to my library</option>
          <option value="Saved">In my library</option>
          {(used.length > 0 || group === 'Selected') && <option>Selected</option>}
        </select>
        {favorites.filter}
      </div>
      <p className="small muted">
        The people in the photos were made with AI and do not exist. Animate them with a lip-sync model. The illustrations by Pablo Stanley via DiceBear can move their mouths in this browser. In Studio, use Still photo and turn on Voice animation.
      </p>
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      {!shown.length ? <p>No presenters match.</p> : null}
      <ul className={list ? 'cw-list' : ''}>
        {shown.map((p) => (
          <li key={p.name} className={p.starter ? 'cw-photo' : undefined}>
            <button type="button" disabled={task.busy || used.includes(p.id)} onClick={() => select(p)}>
              <span>
                <img src={p.src} alt="" loading="lazy" decoding="async" />
              </span>
              <b>{p.name}</b>
              {used.includes(p.id) ? <small>Added</small> : null}
            </button>
            <Favorite person={p} />
          </li>
        ))}
      </ul>
      {asking ? <StarterPortrait person={asking} close={() => ask(undefined)} onPick={onPick} /> : null}
    </>
  );
}
