import Fuse from 'fuse.js';
import { lazy, Suspense, type CSSProperties } from 'react';
import { KINDS, TOOLS } from './registry.ts';
import { go, useRoute } from '../../router.ts';
import { useTabDraft } from '../../pages/common/tab-draft.ts';
import { SearchBox } from '../../pages/common/ui.tsx';
import { Connect } from './tools.tsx';
import { Deliveries } from './deliveries.tsx';
import { Switch } from '../common/parts.tsx';
import { useTitle } from '../frame.tsx';
import './integrations.css';

const Webhooks = lazy(() => import('./automation.tsx').then(({ Webhooks }) => ({ default: Webhooks })));
const search = new Fuse(TOOLS, { keys: ['name', 'text', 'kind'], threshold: 0.32, ignoreLocation: true });
const initial = { query: '', kind: 'All' };
const close = () => location.replace('#/integrations');
const background = () => go('integrations?tool=Webhooks&schedule=1');

export default function IntegrationsScreen() {
  useTitle('Integrations');
  const route = useRoute();
  const tool = TOOLS.find(t => !t.href && t.name === route.query.get('tool'))?.name;
  const { draft: { kind, query }, patch, clear } = useTabDraft(
    'integration-filters', initial, draft => KINDS.some(k => k === draft.kind),
  );
  const hits = (query.trim() ? search.search(query.trim()).map(r => r.item) : TOOLS)
    .filter(t => kind === 'All' || t.kind === kind);
  return <>
    <div className="af md in">
      <h1>Integrations</h1>
      <p className="in-sub">Turn your files into videos or share a finished video with another app.</p>
      <SearchBox label="Find a service" value={query} onChange={query => patch({ query })} />
      <Switch label="Kind" className="in-kinds" value={kind} onChange={kind => patch({ kind })} options={KINDS.map(value => ({ value }))}/>
      {!hits.length && <div role="status">
        <p>No matching tools. Try another search or category.</p>
        <button className="md-btn" type="button" onClick={clear}>Show all tools</button>
      </div>}
      <ul>{hits.map(({ name, text, Icon, tint, href }) => <li key={name}>
        <i style={{ '--tint': tint } as CSSProperties} aria-hidden="true"><Icon size={20}/></i>
        <h2>{name}</h2>
        <p>{text}</p>
        <a className="md-btn" href={href ?? '#/integrations?tool=' + encodeURIComponent(name)} aria-label={`Open ${name}`}>Open</a>
      </li>)}</ul>
    </div>
    <Suspense fallback={<p role="status">Opening integration…</p>}>
      {tool === 'Dropbox' || (tool === 'Webhooks' && route.query.has('schedule'))
        ? <Deliveries key={tool} initial={tool === 'Dropbox' ? 'dropbox' : 'webhook'} close={close}/>
        : tool === 'Webhooks' ? <Webhooks close={close} background={background}/>
        : tool && <Connect key={tool} name={tool} close={close} background={tool === 'Automation Tools' ? background : undefined}/>}
    </Suspense>
  </>;
}
