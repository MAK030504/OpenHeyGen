import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { go } from '../../router.ts';
import { useApp } from '../../services.tsx';
import { Website } from './website.tsx';
import { Page } from '../common/ui.tsx';
import { useTask } from '../common/use-task.ts';
import { StyleArt } from './art.tsx';
import { newKit } from './kits.ts';
import { PURPOSES, styles, type Purpose, type Style } from './styles.ts';

const GROUPS = ['Modern', 'Minimal', 'Bold'] as const;
export function NewSystem() {
  const { store } = useApp(); const task = useTask(); const [purpose, setPurpose] = useState<Purpose | ''>('');
  const [preview,setPreview] = useState<Style>();
  const make = (name: string, colors: string[], style?:Style) => void task.run(async () => {
    const kit = newKit(name, colors);
    if (style) {
      kit.fonts={Title:{id:crypto.randomUUID(),name:style.look==='serif'?'Georgia':'Arial'}};
      kit.motions=['Opening','Lower third','Ending'].map((kind,i)=>({
        id:crypto.randomUUID(),kind:kind as 'Opening'|'Ending'|'Lower third',
        title:name,subtitle:'',enter:style.group==='Bold'?'grow':i===1?'slide':'rise',exit:'fade',ms:450
      }));
    }
    await store.brandKits.put(kit);
    go(`brand/${encodeURIComponent(kit.id)}`);
  });
  const shown = styles.filter((s) => !purpose || s.fits.includes(purpose));
  return <Page title="New Brand System" intro="Choose a starting style or import your own website colors and logo." actions={<Website/>} className="pg-lib bn" back={{ href: '#/brand', label: 'Back to brand systems' }}>
    <div className="bn-filter" role="group" aria-label="What it is for">{[{ value: '' as const, label: 'General' }, ...PURPOSES].map((p) => <button key={p.value} type="button" aria-pressed={purpose === p.value} onClick={() => setPurpose(p.value)}>{p.label}</button>)}</div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {GROUPS.map((g) => { const list = shown.filter((s) => s.group === g); return list.length ? <section key={g} className="bn-group" aria-label={g}><h2>{g}</h2>
      <ul>{list.map((s) => <li key={s.id}><button type="button" className="bs-card" disabled={task.busy} aria-label={`Start from ${s.name}`} onClick={() => make(s.name, s.colors,s)}><StyleArt look={s.look} name={s.name} colors={s.colors} /></button>
        <Button variant="quiet" onClick={()=>setPreview(s)}>Preview {s.name}</Button>
        </li>)}</ul></section> : null; })}
    <div className="pg-row"><Button disabled={task.busy} onClick={() => make('My brand', ['#ffffff', '#191919', '#00c4ff'])}>Start with plain colors</Button>
      <span className="small muted">A style gives you its colors. You can change all of them on the next page.</span></div>
    {preview && <Modal open title={preview.name} onClose={()=>setPreview(undefined)}>
      <div className="pg-stack">
        <div className="bs-card"><StyleArt look={preview.look} name={preview.name} colors={preview.colors}/></div>
        <label>Kit name<input className="input" value={preview.name} maxLength={80} onChange={e=>setPreview({...preview,name:e.target.value})}/></label>
        <div className="pg-row">{preview.colors.map((color,i)=><input type="color" key={i} aria-label={'Color ' + (i+1)}
          value={color} onChange={e=>{const colors=[...preview.colors] as Style['colors']; colors[i]=e.target.value; setPreview({...preview,colors});}}/>)}</div>
        <p>Includes three editable motion presets and a {preview.look==='serif'?'Georgia':'Arial'} title font.</p>
        <Button variant="primary" disabled={!preview.name.trim() || task.busy} onClick={()=>make(preview.name.trim(),preview.colors,preview)}>Save kit and edit</Button>
      </div>
    </Modal>}
  </Page>;
}
