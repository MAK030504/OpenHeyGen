import type { Aspect,Project } from '@openheygen/contracts';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { Monitor, Plus, Smartphone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useRoute } from '../router.ts';
import { useApp,useCollection,useProjects } from '../services.tsx';
import { StubButton } from '../stubs/ui.tsx';
import { AvatarSelect } from './common/avatar-select.tsx';
import { plural } from './common/format.ts';
import { duplicateProject,templateCopy,projectAssetIds,removeUnusedAssets,openNew } from './common/projects.ts';
import { SceneThumb } from './common/scene-thumb.tsx';
import { ASPECTS, Page, SearchBox } from './common/ui.tsx';
import { useTask } from './common/use-task.ts';
import { templates, TOPICS, type Template } from './templates-data.ts';
import { projectFromTemplate } from './templates/build.ts';
import './common/cards.css';
import './templates/templates.css';

const shapeName = (a: Aspect) => ASPECTS.find((x) => x.value === a)?.name ?? a;
const TABS = ['My Templates', 'Recommended', ...TOPICS] as const;
const SCREENS = [{ name: 'Landscape', wide: true, icon: Monitor }, { name: 'Portrait and square', wide: false, icon: Smartphone }];
export default function Templates() {
  const ready = useRoute().query.get('tab') === 'recommended';
  const [query, setQuery] = useState(''); const [wide, setWide] = useState(true); const [tab, setTab] = useState<(typeof TABS)[number]>(ready ? 'Recommended' : 'My Templates'); const [chosen, setChosen] = useState<Template | null>(null);
  useEffect(() => { if (ready) setTab('Recommended'); }, [ready]);
  const words = query.trim().toLowerCase();
  const shown = templates.filter((t) => (tab === 'Recommended' || t.topic === tab) && (t.aspect === '16:9') === wide && `${t.name} ${t.summary}`.toLowerCase().includes(words));
  const {store}=useApp(),projects=useProjects(),own=useCollection('projects')?.filter(p=>p.template&&!p.trashedAt)??[];
  const saved=tab==='My Templates'?own.filter(p=>(p.aspect==='16:9')===wide&&p.title.toLowerCase().includes(words)):[];
  const [adding,show]=useState(false),[picked,pick]=useState<Project>(),task=useTask();
  const save=(p:Project)=>task.run(async()=>{await store.projects.put(templateCopy(p));show(false);setWide(p.aspect==='16:9');setTab('My Templates');setQuery('')});
  const remove=(p:Project)=>task.run(async()=>{if(!confirm(`Remove template “${p.title}”?`))return;await store.projects.remove(p.id);pick(undefined);await removeUnusedAssets(store,projectAssetIds(p))});
  const find = (value: string) => { setQuery(value); if (!own.length&&value.trim() && tab === 'My Templates') setTab('Recommended'); };
  return <Page title="Templates" className="pg-lib tp-page"><div className="tp">
    <div className="tp-find"><SearchBox label="Search templates" value={query} onChange={find} />
      <div className="tp-shapes" role="group" aria-label="Video shape">{SCREENS.map(({ name, wide: w, icon: Icon }) => <button key={name} type="button" aria-pressed={wide === w} aria-label={name} title={name} onClick={() => setWide(w)}><Icon size={17} aria-hidden="true" /></button>)}</div></div>
    <div className="tp-tabs" role="group" aria-label="Kind of template">{TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    <ul className="tp-grid"><li><button type="button" onClick={()=>show(true)} className="tp-new"><i><Plus size={20} aria-hidden="true" /></i>Create Template</button></li>{saved.map(p=><li key={p.id}><button className="tp-tile" type="button" onClick={()=>pick(p)}><SceneThumb project={p}/><span><b>{p.title}</b>{shapeName(p.aspect)}, {plural(p.scenes.length,'scene')}</span></button></li>)}{shown.map((t) => <Card key={t.id} template={t} onOpen={() => setChosen(t)} />)}</ul>
    {shown.length||saved.length ? null : <div className="tp-none" role="status">{tab === 'My Templates'&&!own.length ? <><p className="muted">You have no templates of your own yet.</p><Button onClick={() => setTab('Recommended')}>See Recommended</Button></> : <p className="muted">No templates match. Try a different word, kind or shape.</p>}</div>}</div>
    <Modal title="Create Template" open={adding} onClose={()=>show(false)}><div className="pg-stack"><p>Choose a project to save its scenes, scripts and design without generated takes or notes.</p>
      {projects?.length?projects.map(p=><Button key={p.id} disabled={task.busy} onClick={()=>void save(p)}>{p.title} · {shapeName(p.aspect)}</Button>):<a href="#/home">Create your first video</a>}
      {task.error?<Notice tone="danger">{task.error}</Notice>:null}</div></Modal>
    <Modal title={picked?.title??'Template'} open={!!picked} onClose={()=>pick(undefined)}>{picked?<><ol className="pg-scenes">{picked.scenes.map((s,i)=><li key={s.id}><div className="pg-thumb"><SceneThumb project={picked} scene={i}/></div><p>{s.script}</p></li>)}</ol><div className="pg-row"><Button onClick={()=>void remove(picked)} disabled={task.busy}>Delete template</Button><Button variant="primary" disabled={task.busy} onClick={()=>void task.run(()=>openNew(store,{...duplicateProject(picked),template:false}))}>Use template</Button></div>{task.error?<Notice tone="danger">{task.error}</Notice>:null}</>:null}</Modal>
    <Modal title={chosen?.name ?? 'Template'} open={chosen !== null} onClose={() => setChosen(null)} width={820}>{chosen ? <Details template={chosen} /> : null}</Modal>
  </Page>;
}
function Card({ template: t, onOpen }: { template: Template; onOpen: () => void }) {
  const project = useMemo(() => projectFromTemplate(t), [t]);
  return <li><button type="button" className="tp-tile" style={{ background: t.scenes[0]?.background }} aria-label={`Open the template ${t.name}`} onClick={onOpen}><SceneThumb project={project} placeholder /><span><b>{t.name}</b>{shapeName(t.aspect)}, {plural(t.scenes.length, 'scene')}</span></button></li>;
}
function Details({ template }: { template: Template }) {
  const { store } = useApp(); const [avatarId, setAvatarId] = useState(''); const task = useTask();
  const project = useMemo(() => projectFromTemplate(template, avatarId || null), [template, avatarId]);
  return <><p className="muted">{template.summary} Replace the text in [brackets] with your own.</p>
    <ol className="pg-scenes">{project.scenes.map((s, i) => <li key={s.id}><div className="pg-thumb"><SceneThumb project={project} scene={i} placeholder /></div><p className="small muted">{s.script}</p></li>)}</ol>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div className="pg-row"><AvatarSelect value={avatarId} onChange={setAvatarId} /><Button variant="primary" disabled={task.busy} onClick={() => void task.run(() => openNew(store, project))}>Use template</Button></div></>;
}
