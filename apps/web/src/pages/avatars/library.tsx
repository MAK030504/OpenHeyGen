import Fuse from 'fuse.js';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { key, localValue } from '../common/local.ts';
import { messageOf } from '../common/use-task.ts';
import './library.css';

const favorites = localValue('ov.avatar.favorites', raw => Array.isArray(raw) ? raw.map(key).filter(Boolean) : []);

export function searchPeople<T extends { name: string; id: string }>(people: T[], query: string) {
  if (!query.trim()) return people;
  return new Fuse(people, {keys: ['name', 'voice.name'], threshold: .3, ignoreLocation: true, ignoreDiacritics: true})
    .search(query.trim()).map(match => match.item);
}

export function useFavorites() {
  const saved = favorites.use();
  const [only, setOnly] = useState(false);
  return {
    matches: (item: { id: string }) => !only || saved.includes(item.id),
    only, setOnly,
    filter: <button type="button" className="ppl-pill" aria-pressed={only} onClick={() => setOnly(!only)}>
      <Star size={15} fill={only ? 'currentColor' : 'none'} /> Favorites
    </button>,
  };
}

export function Favorite({ person }: { person: { id: string; name: string } }) {
  const active = favorites.use().includes(person.id);
  const { toast } = useApp();
  return <button type="button" className="avatar-star" aria-pressed={active} aria-label={'Favorite ' + person.name}
    onClick={() => {
      try {
        const ids = new Set(favorites.get());
        if (ids.has(person.id)) ids.delete(person.id);
        else ids.add(person.id);
        favorites.set([...ids]);
      } catch (error) { toast(messageOf(error)); }
    }}>
    <Star size={17} fill={active ? 'currentColor' : 'none'} />
  </button>;
}
