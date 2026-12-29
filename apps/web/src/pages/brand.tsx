import type { BrandKit } from '@openheygen/contracts';
import { Button, Notice } from '@openheygen/ui-theme';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { go, useRoute } from '../router.ts';
import { useApp, useAssetUrl, useCollection } from '../services.tsx';
import { useTeam } from './team/client.ts';
import { BrandDefaults } from './brand/rules.tsx';
import { brandRights, settings } from './brand/policy.ts';
import { StyleArt } from './brand/art.tsx';
import { LogoImage } from './brand/logo-image.tsx';
import { brandFiles, copyKit } from './brand/kits.ts';
import { NewSystem } from './brand/new-system.tsx';
import { System } from './brand/system.tsx';
import { CardMenu } from './common/card-menu.tsx';
import { plural } from './common/format.ts';
import { draftProject, openNew, removeUnusedAssets } from './common/projects.ts';
import { Loading, Page } from './common/ui.tsx';
import { useUndo } from './common/undo.tsx';
import { useTask } from './common/use-task.ts';
import './common/cards.css';
import './brand/brand.css';

/** brand = the list, brand/new = styles to start from, brand/<id> = one system. */
export default function Brand() {
  const {id} = useRoute();
  const team = useTeam();
  const {store} = useApp();
  const task = useTask();
  if (team && !brandRights(team).can('choose','Kit')) {
    const rule = settings(team).workspace;
    return <Page title="Brand Systems" intro={team.name + ' limits kit editing to team administrators.'}>
      <div className="pg-stack">
        <BrandDefaults team={team} kits={[]}/>
        {rule.kit && <p>Default kit · {rule.kit.name} · v{rule.kit.revision}</p>}
        <Button variant="primary" disabled={task.busy} onClick={()=>void task.run(()=>openNew(store,draftProject({})))}>Create a team video</Button>
        {task.error && <Notice tone="danger">{task.error}</Notice>}
      </div>
    </Page>;
  }
  return id === 'new' ? <NewSystem /> : id ? <System key={id} id={id} /> : <List />;
}

function List() {
  const team = useTeam();
  const { store } = useApp(); const kits = useCollection('brandKits'); const undo = useUndo(); const task = useTask();
  const remove = (k: BrandKit) => task.run(async () => {
    await store.brandKits.remove(k.id);
    undo.offer({ label: `Deleted "${k.name}"`, key: k.id, undo: () => store.brandKits.put(k), finish: () => removeUnusedAssets(store, brandFiles(k)) });
  });
  return <Page title="Brand Systems" className="pg-lib" intro="Save your colors, fonts, media and motion in a kit, then use it in any video."
    actions={<label className="btn pg-file">Import kit ZIP<input className="sr-only" type="file" accept=".zip" disabled={task.busy}
      onChange={e=>{
        const file=e.target.files?.[0]; e.target.value='';
        if (file) void task.run(async ({signal})=>{
          const { importKit } = await import('./brand/archive.ts');
          go('brand/' + await importKit(store,file,signal));
        });
      }}/></label>}>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <BrandDefaults team={team} kits={kits ?? []}/>
    {!kits ? <Loading /> : <ul className="bs-grid"><li><a className="bs-card bs-new" href="#/brand/new"><i><Plus size={20} aria-hidden="true" /></i>New Brand System</a></li>
      {kits.map((k) => <li key={k.id} data-key={k.id}><Card kit={k} /><div className="bs-row"><div><h2 title={k.name}>{k.name}</h2><p>{plural(k.colors.length, 'color')}, {k.logoAssetId ? 'with a logo' : 'no logo'}</p></div>
        <CardMenu name={k.name} actions={[{ label: 'Open', icon: Pencil, onSelect: () => go(`brand/${encodeURIComponent(k.id)}`) }, { label: 'Make a copy', icon: Copy, onSelect: () => void task.run(() => store.brandKits.put(copyKit(k))) }, { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void remove(k) }]} /></div></li>)}</ul>}
    {kits && !kits.length ? <p className="muted">Save your colors and logo once, then pick them in the studio.</p> : null}
    {undo.bar}
  </Page>;
}
function Card({ kit }: { kit: BrandKit }) {
  const url = useAssetUrl(kit.logoAssetId);
  return <button type="button" className="bs-card" aria-label={`Open ${kit.name}`} onClick={() => go(`brand/${encodeURIComponent(kit.id)}`)}><StyleArt look="panel" name={kit.name} colors={kit.colors} />{url ? <LogoImage src={url} alt="" /> : null}</button>;
}
