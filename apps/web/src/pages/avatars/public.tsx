import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';
import { Notice } from '@openheygen/ui-theme';
import { useMemo, useState } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import '../batch/choose.css';

const people = ['Sage', 'Fern', 'Leon', 'Noor', 'Sky', 'Luca', 'Rowan', 'June', 'Amber', 'Elliot', 'Ash', 'Kai'];
export function publicPortrait(name: string) {
  return createAvatar(avataaars, {
    seed: 'OpenHeyGen-' + name,
    size: 640,
    backgroundColor: ['dbe8ff', 'ffe3d0', 'eddfff', 'd7f8ee'],
  }).toDataUri();
}
export function PublicAvatars({ list, onPick, used = [] }: { list: boolean; onPick: (id: string) => void; used?: string[] }) {
  const task = useTask(),
    { store } = useApp();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const portraits = useMemo(() => people.map((name) => ({ name, src: publicPortrait(name), id: 'illustrated-' + name })), []);
  const select = (person: (typeof portraits)[number]) =>
    task.run(async ({ signal }) => {
      const prior = await store.avatars.get(person.id);
      if (prior && prior.consent.basis === 'synthetic') {
        if (!prior.consent.attestedAt) throw Error('Review permission for this saved portrait in Identity Vault first.');
        onPick(prior.id);
        return;
      }
      const image = new Image();
      image.src = person.src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 640;
      canvas.getContext('2d')!.drawImage(image, 0, 0, 640, 640);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Cannot draw this avatar.'))), 'image/png'),
      );
      signal.throwIfAborted();
      const asset = await store.addAsset({ name: person.name, blob, kind: 'image' });
      try {
        const id = prior ? crypto.randomUUID() : person.id;
        await store.avatars.put({
          id,
          name: person.name,
          photoAssetId: asset.id,
          createdAt: Date.now(),
          consent: {
            basis: 'synthetic',
            attestedAt: Date.now(),
            note: 'DiceBear Avataaars by Pablo Stanley, free for personal and commercial use.',
          },
        });
        onPick(id);
      } catch (error) {
        await store.assets.remove(asset.id);
        throw error;
      }
    });
  const shown = portraits.filter(
    (p) =>
      p.name.toLowerCase().includes(query.trim().toLowerCase()) && (group === 'All' || (group === 'Saved') === used.includes(p.id)),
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
          <option>Available</option>
          <option value="Saved">Selected</option>
        </select>
      </div>
      <p className="small muted">
        Illustrations by Pablo Stanley via DiceBear. Selecting one saves it locally. Use still-photo mode for cartoon faces.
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
          </li>
        ))}
      </ul>
    </>
  );
}
