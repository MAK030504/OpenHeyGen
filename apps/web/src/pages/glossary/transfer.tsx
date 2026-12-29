import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useMemo, useState } from 'react';
import { useApp } from '../../services.tsx';
import { download, plural } from '../common/format.ts';
import { messageOf, useTask } from '../common/use-task.ts';
import { fields, keys, matchHeaders, readSheet, SheetErrors, sheetTerms, spreadsheet, type Sheet } from './sheet.ts';
import { exportTerms, MAX_GLOSSARY_BYTES, mergeTerms, parseTerms, termStore, type Term } from './terms.ts';

interface Pending { name:string; sheet?:Sheet; backup?:Term[] }
export function useTransfer(run: (work: () => Promise<void>) => unknown) {
  const [pending,review] = useState<Pending>();
  const [saving,choose] = useState(false);
  return {
    save: () => choose(true),
    template: () => void run(async ()=>download(await spreadsheet(),'glossary-example.xlsx')),
    csvTemplate: () => void run(async ()=>download(await spreadsheet(undefined,'csv'),'glossary-example.csv')),
    load: (file: File | undefined) => { if (file) void run(async () => {
      if (file.size > MAX_GLOSSARY_BYTES) throw new Error('This file is over 5 MB. Split it into smaller files first.');
      review(/\.json$/i.test(file.name) ? {name:file.name,backup:parseTerms(await file.text(),true)} :
        {name:file.name,sheet:await readSheet(file)});
    }); },
    dialog: <>
      {pending && <Review pending={pending} close={()=>review(undefined)}/>}
      {saving && <Export close={()=>choose(false)}/>}
    </>,
  };
}

function Export({close}:{close:()=>void}) {
  const task = useTask();
  const save = (format:'xlsx'|'csv') => void task.run(async ({signal})=>{
    const blob = await spreadsheet(termStore.get(),format);
    signal.throwIfAborted();
    download(blob,'glossary.'+format);
    close();
  });
  return <Modal open title="Export glossary" onClose={close} width={460}>
    <div className="pg-stack">
      <p>Save a full backup to move your rules and voice recordings to another device.</p>
      <Button variant="primary" disabled={task.busy} onClick={()=>{
        download(exportTerms(termStore.get()),'glossary.json');
        close();
      }}>Download JSON backup</Button>
      <p>Use a spreadsheet to edit terms, pronunciations and translations. Recordings stay in the JSON backup.</p>
      <Button disabled={task.busy} onClick={()=>save('xlsx')}>Download Excel spreadsheet</Button>
      <Button disabled={task.busy} onClick={()=>save('csv')}>Download CSV</Button>
      {task.busy && <span role="status">Preparing your spreadsheet…</span>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
    </div>
  </Modal>;
}

function Review({pending,close}:{pending:Pending;close:()=>void}) {
  const {toast} = useApp();
  const {sheet,backup} = pending;
  const terms = termStore.use();
  const [mapping,set] = useState(()=>matchHeaders(sheet?.headers ?? []));
  const [error,fail] = useState('');
  const [consent,confirm] = useState(false);
  const hasAudio = backup?.some(t=>t.say.some(r=>r.recording));
  const result = useMemo(()=>{
    try {
      const incoming = sheet ? sheetTerms(sheet,mapping) : backup!;
      const paused = incoming.flatMap(t=>t.sourceRow && t.keep && t.translate.length ? [t.sourceRow] : []);
      return {plan:mergeTerms(terms,incoming), paused};
    } catch (e) {
      if (e instanceof SheetErrors) return {issues:e.issues};
      return {error:messageOf(e)};
    }
  },[terms,sheet,backup,mapping]);
  const plan = result.plan;
  const summary = plan && [plural(plan.added,'new term'),plan.updated+' updated',plan.skipped+' unchanged',
    plural(plan.addedRules,'rule')+' added',plural(plan.skippedRules,'rule')+' skipped'].join(' · ');
  return <Modal open title="Review glossary import" onClose={close} width={580}>
    <div className="pg-stack gd-review">
      <p>{pending.name}</p>
      {sheet && <>
        <p>Match the columns and use one row per rule. Leave the language blank to apply a rule everywhere. To keep the original spelling for one language, choose Yes under Do not translate and leave the translation blank.</p>
        <div className="gd-map">{keys.map(k=><label key={k} className="field">
          {fields[k]}{k==='term'?' (required)':''}
          <select className="input" value={mapping[k]} onChange={e=>{set({...mapping,[k]:Number(e.target.value)});fail('');}}>
            <option value={-1}>{k==='term'?'Choose a column':'Ignore'}</option>
            {sheet.headers.map((h,i)=><option key={i} value={i}>{i+1} · {h || 'Untitled'}{sheet.rows[0]?.[i]?' — '+sheet.rows[0][i]!.slice(0,40):''}</option>)}
          </select>
        </label>)}</div>
      </>}
      {result.error && <Notice tone="warn">{result.error}</Notice>}
      {result.issues && <>
        <Notice tone="warn">Fix the marked rows and choose the file again. No terms have been saved.</Notice>
        <details open>
          <summary>{plural(result.issues.length,'problem')}</summary>
          <p style={{whiteSpace:'pre-line'}}>{result.issues.join('\n')}</p>
        </details>
      </>}
      {plan && <>
        <b role="status">{summary}</b>
        {!!result.paused?.length && <details open>
          <summary>{plural(result.paused.length,'row')} with paused translations</summary>
          <Notice tone="warn">A translation with Yes under Do not translate pauses translations for the term in every language.
            Check {result.paused.length===1?'row':'rows'} {result.paused.join(', ')} before importing.</Notice>
        </details>}
        {!!plan.conflicts.length && <details open>
          <summary>{plural(plan.conflicts.length,'conflict')} · Existing rules take priority</summary>
          <p style={{whiteSpace:'pre-line'}}>{plan.conflicts.join('\n')}</p>
        </details>}
        {hasAudio && <label className="pg-check">
          <input type="checkbox" checked={consent} onChange={e=>confirm(e.target.checked)}/>
          I have permission to use the recorded voices in this backup.
        </label>}
      </>}
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="pg-row">
        <Button variant="primary" disabled={!plan || !(plan.added+plan.updated) || !!hasAudio && !consent} onClick={()=>{
          if (!plan) return;
          try {
            if (JSON.stringify(termStore.get())!==JSON.stringify(terms)) throw Error('Your glossary changed. Review the updated list before importing.');
            termStore.set(plan.terms);
            toast('Glossary saved · '+summary);
            close();
          } catch (e) { fail(messageOf(e)); }
        }}>Import terms</Button>
        <Button onClick={close}>Cancel</Button>
      </div>
    </div>
  </Modal>;
}
