import Fuse from 'fuse.js';
import { useState } from 'react';
import { KINDS, TOOLS } from '../../modules/integrations/registry.ts';

const search = new Fuse(TOOLS, { keys: ['name', 'text', 'kind'], threshold: 0.32, ignoreLocation: true });
export function Integrations() {
  const [query, filter] = useState(''),
    [kind, select] = useState('All');
  const hits = (query.trim() ? search.search(query.trim()).map((r) => r.item) : TOOLS).filter(
    (t) => kind === 'All' || t.kind === kind,
  );
  return (
    <section className="hp-directory">
      <small>Integrations</small>
      <h1>Connect OpenHeyGen to your tools</h1>
      <p>Import a spreadsheet, turn documents into drafts, or send a webhook for a finished video.</p>
      <input
        type="search"
        placeholder="Find a service"
        aria-label="Find a service"
        value={query}
        onChange={(e) => filter(e.target.value)}
      />
      <div className="hp-tabs">
        {KINDS.map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => select(k)}>
            {k}
          </button>
        ))}
      </div>
      {!hits.length && <p>No matching tools. Try a different search.</p>}
      <div className="hp-grid">
        {hits.map(({ name, text, href, Icon, tint }) => (
          <a key={name} href={href ?? '#/integrations?tool=' + encodeURIComponent(name)}>
            <Icon style={{ background: tint }} />
            <b>{name}</b>
            {text}
          </a>
        ))}
      </div>
    </section>
  );
}
