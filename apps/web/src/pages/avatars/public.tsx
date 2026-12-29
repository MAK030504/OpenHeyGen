import { people, publicPortrait, saveIllustration } from './illustration.ts';
export { publicPortrait } from './illustration.ts';
import { Notice } from '@openheygen/ui-theme';
import { useMemo, useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import '../batch/choose.css';
import { Favorite, searchPeople, useFavorites } from './library.tsx';

export function PublicAvatars({ list, onPick, used = [] }: { list: boolean; onPick: (id: string) => void; used?: string[] }) {
  const task = useTask(),
    { store } = useApp();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const avatars = useCollection('avatars');
  const saved = new Set(avatars?.map(avatar => avatar.id));
  const portraits = useMemo(() => people.map((name) => ({ name, src: publicPortrait(name), id: 'illustrated-' + name })), []);
  const select = (person: (typeof portraits)[number]) =>
    task.run(async ({ signal }) => {
      onPick(await saveIllustration(store, person.name, signal));
    });
  const favorites = useFavorites();
  const shown = searchPeople(portraits, query).filter(
    (p) => favorites.matches(p) && (group === 'All' || (group === 'Saved' ? saved.has(p.id) :
      group === 'Selected' ? used.includes(p.id) : !saved.has(p.id))),
  );
  return (
    <>
      <div className="cw-row">
        <label className="cw-find">
          <input
            aria-label="Search public avatars"
            type="search"
            placeholder="Search illustrations"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className="input"
          style={{ width: 'auto' }}
          aria-label="Filter illustrations"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option>All</option>
          <option value="Available">New to my library</option>
          <option value="Saved">In my library</option>
          {(used.length > 0 || group === 'Selected') && <option>Selected</option>}
        </select>
        {favorites.filter}
      </div>
      <p className="small muted">
        Illustrations by Pablo Stanley via DiceBear. Selecting one saves it locally. Use Still photo and turn on Voice animation in Studio for moving mouths.
      </p>
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      {!shown.length ? <p>No illustrations match.</p> : null}
      <ul className={list ? 'cw-list' : ''}>
        {shown.map((p) => (
          <li key={p.name}>
            <button type="button" disabled={task.busy || used.includes(p.id)} onClick={() => void select(p)}>
              <span>
                <img src={p.src} alt="" />
              </span>
              <b>{p.name}</b>
              {used.includes(p.id) ? <small>Added</small> : null}
            </button>
            <Favorite person={p} />
          </li>
        ))}
      </ul>
    </>
  );
}
