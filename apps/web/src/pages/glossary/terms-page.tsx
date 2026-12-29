import { BRAND, Button, EmptyState, Field, Modal, Notice } from '@openheygen/ui-theme';
import { ArrowLeft, BookA, CircleHelp, Download, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CloudUp } from '../../shell/icons.tsx';
import { useRoute } from '../../router.ts';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { plural } from '../common/format.ts';
import { SearchBox, Select } from '../common/ui.tsx';
import { useUndo } from '../common/undo.tsx';
import { useTask } from '../common/use-task.ts';
import { Detail } from './detail.tsx';
import { byLetter, filterTerms, languagesOf, newTerm, TERM_LIMIT, termStore, type Rule, type Term } from './terms.ts';
import { useTransfer } from './transfer.tsx';

const RULES: Array<[Rule, string]> = [['say', 'Pronunciation'], ['translate', 'Translation'], ['keep', `Don't translate`]];
function summary(t:Term) {
  const kept=t.translate.filter(e=>e.keep).length;
  const translated=t.translate.length-kept;
  return [t.keep ? `Don't translate` : kept ? 'Keep in '+plural(kept,'language') : '',
    t.say.length ? plural(t.say.length,'pronunciation') : '', translated ? plural(translated,'translation') : '',
  ].filter(Boolean).join(', ') || 'No rule yet';
}

export function Terms() {
  const tour=useRef<ReturnType<typeof driver>|null>(null);
  const autoTour = useRoute().query.has('tour');
  useEffect(()=>{
    const frame=autoTour ? requestAnimationFrame(startTour) : undefined;
    return ()=>{if (frame!==undefined) cancelAnimationFrame(frame);tour.current?.destroy();};
  },[autoTour]);
  function startTour(){
    tour.current?.destroy();
    tour.current=driver({showProgress:true,popoverClass:'gt-tour',disableActiveInteraction:true,steps:[
      {element:'.gt-bar',popover:{title:'Find a word',description:'Search by name or filter by language and rule.'}},
      {element:'.gt-actions .btn-primary',popover:{title:'Add a term',description:'Create a name here. Choose a pronunciation or a translation for each language.'}},
      {element:document.querySelector('.gd-tabs') ? '.gd-tabs' : undefined,popover:{title:'Choose how a name sounds',description:'Preview a pronunciation on its own or in a sentence before saving. The local English voice can also use your recording or IPA.'}},
      {element:document.querySelector('.gd-result') ? '.gd-result' : undefined,popover:{title:'Check a regional rule',description:'Give a term a translation in French, then keep the original in fr-CA. Check each language to see the spelling and pronunciation that will apply.'}},
      {element:'.gt-actions .pg-file',popover:{title:'Bring in your terms',description:'Choose a CSV or Excel file. Match columns and review any conflicts before saving.'}},
      {element:'.gt-help',popover:{title:'Start from an example',description:'Download a sample spreadsheet with a pronunciation, a translation and a name that stays the same in every language.'}},
      {element:'.gt-export',popover:{title:'Back up your glossary',description:'Download JSON to keep your recordings, or a spreadsheet to edit the written rules.'}}
    ]});tour.current.drive();
  }
  const terms = termStore.use(); const task = useTask(); const undo = useUndo(); const { save, load, template, csvTemplate, dialog } = useTransfer(task.run);
  const [query, setQuery] = useState(''); const [rule, setRule] = useState<Rule | ''>(''); const [language, setLanguage] = useState('');
  const [openId, setOpenId] = useState<string | null>(null); const [adding, setAdding] = useState(false); const detail = useRef<HTMLElement>(null);
  useEffect(() => { document.title = `Brand Glossary terms - ${BRAND.name}`; scrollTo(0, 0); }, []);
  const shown = filterTerms(terms, { query, rule, language }); const groups = byLetter(shown); const open = shown.find((t) => t.id === openId) ?? groups[0]?.terms[0];
  const change = (t: Term) => task.run(async () => {
    const now = termStore.get();
    const current = now.find(x=>x.id===t.id);
    if (!current) throw Error('This term was removed. Add it again to save the rule.');
    if (JSON.stringify(current) !== JSON.stringify(open))
      throw Error('This term changed in another tab. Check its current rules before saving.');
    termStore.set(now.map(x=>x.id===t.id ? t : x));
    return true;
  });
  const remove = (t: Term) => task.run(async () => { const before = termStore.get(); termStore.set(before.filter((x) => x.id !== t.id)); undo.offer({ label: `Deleted "${t.text}"`, key: t.id, undo: async () => termStore.set([...termStore.get().filter((x) => x.id !== t.id), t]) }); });
  // On a phone the open term is under the list, so it has to be brought into view.
  const show = (id: string) => { setOpenId(id); if (matchMedia('(max-width: 1099px)').matches) setTimeout(() => detail.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); };
  return <div className="gt"><header className="gt-head"><a className="icon-btn" href="#/glossary" aria-label="Back to the overview" title="Back to the overview"><ArrowLeft size={16} aria-hidden="true" /></a><h1>Brand Glossary</h1></header>
    <div className="gt-bar"><SearchBox label="Search terms" value={query} onChange={setQuery} />
      <Select label="Rule" value={rule} onChange={(v) => setRule(v as Rule | '')}><option value="">All rules</option>{RULES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</Select>
      <Select label="Language" value={language} onChange={setLanguage}><option value="">Languages</option>{languagesOf(terms).map((l) => <option key={l}>{l}</option>)}</Select><b role="status">{plural(shown.length, 'term')}</b>
      <div className="gt-actions"><button type="button" onClick={startTour} className="btn btn-quiet"><CircleHelp size={16} aria-hidden="true" />Take a tour</button><Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" />New term</Button>
        <label className="btn btn-quiet pg-file"><CloudUp size={16} aria-hidden="true" />Import<input type="file" disabled={task.busy} className="sr-only" accept=".json,.csv,.tsv,.xlsx" onChange={(e) => { load(e.target.files?.[0]); e.target.value = ''; }} /></label><Button className="gt-export" variant="quiet" disabled={!terms.length} onClick={save}><Download size={16} aria-hidden="true" />Export</Button></div></div>
    <div className="gt-help">
      <span>{task.busy?'Preparing your file…':'Import an Excel, CSV, TSV or JSON file up to 5 MB.'}</span>
      <button className="btn btn-quiet gt-template" type="button" disabled={task.busy} onClick={template}>Download Excel example</button>
      <button className="btn btn-quiet gt-template" type="button" disabled={task.busy} onClick={csvTemplate}>Download CSV example</button>
    </div>
    {dialog}
    {task.error ? <div className="gt-note"><Notice tone="danger">{task.error}</Notice></div> : null}
    {!open ? <div className="gt-note"><EmptyState icon={<BookA />} title={terms.length ? 'No terms match' : 'No terms yet'}>{terms.length ? 'Try a different word or filter.' : 'Add a name or a word that should always be said or translated the same way.'}</EmptyState></div>
      : <div className="gt-main"><div className="gt-list">{groups.map((g) => <section key={g.letter} aria-label={g.letter}><h2>{g.letter}</h2><ul>{g.terms.map((t) => <li key={t.id}><button type="button" data-key={t.id} aria-current={t === open ? 'true' : undefined} onClick={() => show(t.id)}><b>{t.text}</b><span>{summary(t)}</span></button></li>)}</ul></section>)}</div>
        <Detail key={open.id} ref={detail} term={open} onChange={change} onDelete={() => void remove(open)} /></div>}
    <Modal title="New term" open={adding} onClose={() => setAdding(false)} width={440}><NewTerm onDone={(t) => { setAdding(false); setQuery(''); setRule(''); setLanguage(''); show(t.id); }} /></Modal>
    {undo.bar}
  </div>;
}
function NewTerm({ onDone }: { onDone: (t: Term) => void }) {
  const [text, setText] = useState(''); const [keep, setKeep] = useState(false); const [error, setError] = useState('');
  return <form className="pg-form" onSubmit={(e) => { e.preventDefault(); try { const now = termStore.get(); const t = newTerm(now, text, keep); termStore.set([...now, t]); onDone(t); } catch (x) { setError(x instanceof Error ? x.message : 'The term was not saved. Try again.'); } }}>
    <Field label="Term"><input className="input" data-focus required placeholder="For example, Cove" maxLength={TERM_LIMIT.text} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} /></Field>
    <label className="pg-check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Do not translate it</label>
    {error ? <Notice tone="danger">{error}</Notice> : null}<Button type="submit" variant="primary" disabled={!text.trim()}>Add the term</Button></form>;
}
