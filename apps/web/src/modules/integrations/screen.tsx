/** Other tools this app could talk to, by kind. The original is closed to guests, so this follows the app library. */
import { KINDS, TOOLS } from './registry.ts';
import { useRoute } from '../../router.ts';
import { useState, type CSSProperties } from 'react';
import { Deliveries } from './deliveries.tsx';
import { Automation } from './automation.tsx';
import {Connect} from './tools.tsx';
import { Switch } from '../common/parts.tsx';
import { useTitle } from '../frame.tsx';
import './integrations.css';

export default function IntegrationsScreen() {
  useTitle('Integrations');
  const wanted = useRoute().query.get('tool');
  const [tool,set]=useState(() => TOOLS.find(t => !t.href && t.name === wanted)?.name ?? ''); const [kind, setKind] = useState<(typeof KINDS)[number]>('All');
  return <div className="af md in"><h1>Integrations</h1><p className="in-sub">Connect the tools you already use, so that a video can start or end in them.</p>
    <Switch label="Kind" className="in-kinds" value={kind} onChange={setKind} options={KINDS.map((value) => ({ value }))} />
    <ul>{TOOLS.filter((t) => kind === 'All' || t.kind === kind).map(({ name, text, Icon, tint, href }) => <li key={name}><i style={{ '--tint': tint } as CSSProperties} aria-hidden="true"><Icon size={20} /></i><h2>{name}</h2><p>{text}</p>
      {href ? <a className="md-btn" href={href} aria-label={`Open ${name}`}>Open</a> : <button type="button" className="md-btn" aria-label={`Open ${name}`} onClick={()=>set(name)}>Open</button>}</li>)}</ul>
    {tool==='Dropbox' || tool==='Deliveries' ? <Deliveries initial={tool==='Dropbox'?'dropbox':'webhook'} close={()=>set('')}/> :
    tool==='Automation Tools'||tool==='Webhooks' ? <Automation webhooks={tool==='Webhooks'} close={()=>set('')} background={()=>set('Deliveries')} /> : tool?<Connect name={tool} close={()=>set('')}/>:null}
  </div>;
}
