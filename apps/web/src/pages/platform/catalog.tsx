import { lazy, Suspense, useState } from 'react';
import { channels, KINDS } from '../../modules/integrations/registry.ts';
import { useDirectory } from '../../modules/integrations/directory.ts';
import '../../modules/integrations/spreadsheet.css';

const Connect = lazy(() => import('../../modules/integrations/tools.tsx').then(({ Connect }) => ({ default: Connect })));
export function Integrations() {
  const { query, kind, channel, patch, clear, hits } = useDirectory();
  const [sheet, show] = useState<'file' | 'example' | null>(null);
  return (
    <section className="hp-directory hp-integrations">
      <small>Integrations</small>
      <h1>Turn a spreadsheet into videos</h1>
      <p>Fill a template from your spreadsheet, make a video for each row, or connect an app to share finished videos.</p>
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
        {channels.map((k) => (
          <button key={k} aria-pressed={channel === k} onClick={() => patch({channel: k})}>
            {k}
          </button>
        ))}
        <label>Use case
          <select value={kind} onChange={event => patch({ kind: event.target.value })}>
            {KINDS.map(option => <option key={option}>{option}</option>)}
          </select>
        </label>
      </div>
      {!!hits.length && <small role="status">{hits.length} {hits.length === 1 ? 'tool' : 'tools'}</small>}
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
      {sheet && <Suspense fallback={<p role="status">Opening spreadsheet tools…</p>}>
        <Connect key={sheet} name="Spreadsheets" sample={sheet === 'example'} close={() => show(null)}/>
      </Suspense>}
    </section>
  );
}
