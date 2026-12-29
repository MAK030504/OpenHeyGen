import Fuse from 'fuse.js';
import { useState } from 'react';
import { KINDS, TOOLS } from '../../modules/integrations/registry.ts';
import { Connect } from '../../modules/integrations/tools.tsx';
import { useTabDraft } from '../common/tab-draft.ts';

const search = new Fuse(TOOLS, { keys: ['name', 'text', 'kind'], threshold: 0.32, ignoreLocation: true });
const initial = { query: '', kind: 'All' };
export function Integrations() {
  const { draft: { query, kind }, patch, clear } = useTabDraft(
    'integration-filters', initial, draft => KINDS.some(k => k === draft.kind),
  );
  const [sheet, show] = useState<'file' | 'example' | null>(null);
  const hits = (query.trim() ? search.search(query.trim()).map((r) => r.item) : TOOLS).filter(
    (t) => kind === 'All' || t.kind === kind,
  );
  return (
    <section className="hp-directory hp-integrations">
      <small>Integrations</small>
      <h1>Turn a spreadsheet into videos</h1>
      <p>Make a draft for each row, or find another tool to bring in scripts and share finished videos.</p>
      <div className="sheet-actions">
        <button className="hg-btn-cyan" onClick={() => show('file')}>Import a spreadsheet</button>
        <button className="hg-btn-soft" onClick={() => show('example')}>Try an example CSV</button>
      </div>
      <input
        type="search"
        placeholder="Find a service"
        aria-label="Find a service"
        value={query}
        onChange={(e) => patch({query: e.target.value})}
      />
      <div className="hp-tabs" role="group" aria-label="Filter tools">
        {KINDS.map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => patch({kind: k})}>
            {k}
          </button>
        ))}
      </div>
      {!hits.length && <div role="status">
        <p>No matching tools. Try another search or category.</p>
        <button className="hg-btn-soft" onClick={clear}>Show all tools</button>
      </div>}
      <div className="hp-grid">
        {hits.map(({ name, text, href, Icon, tint }) => (
          <a key={name} href={href ?? '#/integrations?tool=' + encodeURIComponent(name)}>
            <Icon aria-hidden="true" style={{ background: tint }} />
            <b>{name}</b>
            {text}
          </a>
        ))}
      </div>
      {sheet && <Connect name="Spreadsheets" sample={sheet === 'example'} close={() => show(null)}/>}
    </section>
  );
}
