import { useEffect, useState } from 'react';
import { get, set } from 'idb-keyval';
import useUndo from 'use-undo';
import type { Asset } from '@openheygen/contracts';
import {
  estimateImagineModel, loadImagineModels, officialProvider, officialProviderId, readDraftSeconds, runImagineModel, savedImagineModels, type ImagineModel,
} from '@openheygen/providers';
import { Button, Field, Notice } from '@openheygen/ui-theme';
import { videoLayer } from '../../editor/video-layer.ts';
import { download, fileName } from '../../pages/common/format.ts';
import { draftProject, openNew } from '../../pages/common/projects.ts';
import { Loading, Page } from '../../pages/common/ui.tsx';
import { progressText, useTask } from '../../pages/common/use-task.ts';
import { go, useRoute } from '../../router.ts';
import { useApp, useAssetUrl } from '../../services.tsx';
import { initialInput, inputError, ModelFields } from './fields.tsx';
import { draftKey, forgetJob, jobLog, lastModel, pendingJob, removeDraft, resultKey, saveDraft, useLength,
  type Draft, type Pending, type Output } from './session.ts';
import './page.css';

const labels = { image: 'Create an image', edit: 'Edit an image', video: 'Make a video', avatar: 'Animate a portrait', enhance: 'Enhance a photo', upscale: 'Upscale a video' };
const downloadApp = 'https://github.com/imagine-art/OpenHeyGen/releases/latest';
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
const modelLink = (id: string) => 'imagine?model=' + encodeURIComponent(id);
const blank = (model: ImagineModel): Draft => ({ input: initialInput(model), draftLength: '' });
function example(model: ImagineModel) {
  if (model.kind === 'avatar') return 'Look at the camera and give a small nod at the end.';
  if (model.kind === 'edit') return 'Keep the subject and replace the background with a sunlit courtyard.';
  return model.type === 'image' ? 'A ceramic sailboat on a blue shelf, soft morning light, editorial photograph.' :
    'A paper sailboat drifts across a rain puddle. The camera slowly follows it at water level.';
}

function Result({ id }: { id: string }) {
  const { store } = useApp();
  const url = useAssetUrl(id);
  const [asset, show] = useState<Asset>();
  const task = useTask();
  useEffect(() => { void store.assets.get(id).then(a => show(a ?? undefined)).catch(() => task.fail('Open your media library to find this result.')); }, [id, store, task.fail]);
  if (!asset || !url) return task.error ? <Notice tone="warn">{task.error}</Notice> : null;
  const edit = () => task.run(async ({ signal }) => {
    const ratio = (asset.width || 1) / (asset.height || 1);
    const project = draftProject({ title: asset.name, aspect: ratio > 1.2 ? '16:9' : ratio < .8 ? '9:16' : '1:1' });
    if (asset.kind === 'video') project.scenes[0]!.elements.push(await videoLayer(store, project, asset.name, asset.blob, id));
    else project.scenes[0]!.background = { kind: 'image', assetId: id };
    signal.throwIfAborted();
    await openNew(store, project);
  });
  const ext = asset.blob.type.split('/')[1]?.split(';')[0] || (asset.kind === 'image' ? 'png' : 'mp4');
  return <div className="model-output">
    {asset.kind === 'video' ? <video controls playsInline src={url}/> : <img src={url} alt={asset.name}/>}
    <div className="pg-row"><Button onClick={() => download(asset.blob, fileName(asset.name, ext))}>Download</Button>
      <Button onClick={edit} disabled={task.busy}>Open in Studio</Button></div>
    {task.error && <Notice tone="warn">{task.error}</Notice>}
  </div>;
}

function ModelForm({ model, initial, previous, pending, change, refreshing }: {
  model: ImagineModel; initial: Draft; previous?: Output; pending?: Pending; change: (job?: Pending) => void; refreshing: boolean;
}) {
  const app = useApp();
  const provider = app.providers.find(p => p.manifest.id === officialProviderId)!;
  const ready = app.isReady(provider);
  const [history, controls] = useUndo(initial);
  const draft = history.present;
  const { input } = draft;
  const [result, display] = useState(previous);
  const [saved, mark] = useState<Draft>();
  const [storageError, warn] = useState('');
  const task = useTask();
  const measured = useLength(model, draft);
  const lookup = useTask();
  const [verified, verify] = useState<{ id: string; seconds: number }>();
  const draftId = String(input.draft_id || '');
  const length = measured.manual && ready ? { ...measured, seconds: draftId && draftId === verified?.id ? verified.seconds : undefined } : measured;
  const checkDraft = () => lookup.run(async ctx => {
    const seconds = await readDraftSeconds(draftId, { ...ctx, credentials: app.credentialsFor(officialProviderId) });
    ctx.signal.throwIfAborted();
    verify({ id: draftId, seconds });
  });
  const quote = estimateImagineModel(model, input, length.seconds);
  const cost = quote.usd == null ? undefined : price.format(quote.usd);
  const error = length.error || inputError(model, input, length.seconds);
  const same = pending?.model === model.id;
  const resume = same && !!pending?.ticket;
  const retired = !!model.deprecated_at && Date.parse(model.deprecated_at) <= Date.now();
  const locked = task.busy || !!pending;
  const persist = async () => {
    await saveDraft(model.id, draft);
    mark(draft);
    warn('');
  };
  useEffect(() => {
    void persist().catch(() => warn('Draft could not be saved. Free some storage on this device.'));
  }, [draft, model.id]);
  const start = () => {
    if (!resume && (pending || !cost || error || retired || refreshing)) return;
    if (!resume && !window.confirm('Send these settings, files and links to ' + officialProvider + ' for ' + cost +
      '? Continue only if you have permission from everyone shown or heard and accept the charge. Stopping the wait may still cost money.')) return;
    void task.run(async ctx => {
      const job = jobLog(model.id, pending, change);
      if (!resume) await persist();
      const response = await runImagineModel(model, input, { ...ctx, credentials: app.credentialsFor(officialProviderId), job }, length.seconds);
      const assets: string[] = [];
      for (const blob of response.files) {
        ctx.signal.throwIfAborted();
        const name = String(input.prompt || model.name || model.id).slice(0, 70);
        const asset = await app.store.addAsset({ name, kind: model.type, blob, ...(model.type === 'image' && { creative: { kind: 'image' as const } }) });
        assets.push(asset.id);
      }
      const savedOutput = { job: response.id, assets };
      await set(resultKey(model.id), savedOutput);
      display(savedOutput);
      await job.over();
    });
  };
  return <div className="model-layout">
    <section className="card model-panel">
      <div className="pg-row">
        <Button disabled={locked || !controls.canUndo} onClick={controls.undo}>Undo</Button>
        <Button disabled={locked || !controls.canRedo} onClick={controls.redo}>Redo</Button>
        {model.inputs.some(f => f.name === 'prompt') && <Button disabled={locked} onClick={() => controls.set({ ...draft, input: { ...input, prompt: example(model) } })}>Try an example</Button>}
        <Button disabled={locked} onClick={() => {
          if (!window.confirm('Remove the saved inputs for this model from this device?')) return;
          void removeDraft(model.id).then(() => controls.reset(blank(model))).catch(() => warn('The draft could not be cleared.'));
        }}>Clear inputs</Button>
      </div>
      <ModelFields model={model} input={input} disabled={locked} onChange={input => controls.set({ ...draft, input })}/>
      {length.manual && ready && <>
        <Button onClick={checkDraft} disabled={!draftId || locked || lookup.busy}>{lookup.busy ? 'Checking draft…' : 'Check draft length and price'}</Button>
        {lookup.error && <Notice tone="warn">{lookup.error}</Notice>}
      </>}
      {length.manual && !ready && <Field label="Length of the original draft in seconds" help="Use the duration shown for this draft in your account.">
        <input className="input" type="number" min={length.manual.min} max={length.manual.max} step="1" value={draft.draftLength}
          disabled={locked} onChange={e => controls.set({ ...draft, draftLength: e.target.value })}/></Field>}
      <p className="muted small">{saved === draft ? 'Inputs saved on this device.' : 'Saving inputs…'} {storageError}</p>
      {result && <><h2>Last result</h2><p className="muted small">Saved to your media · Job {result.job}</p>
        {result.assets.map(id => <Result key={id} id={id}/>)}</>}
    </section>
    <section className="card model-panel model-summary">
      <strong>{officialProvider} · Official</strong>
      <h2>{resume ? 'Collect your result' : cost && !length.error ? cost + ' per request' : 'Price unavailable'}</h2>
      <div>{resume ? 'Checks the saved job without starting a new one.' : quote.note}</div>
      {length.seconds != null && <span>Input length {length.seconds.toFixed(2)} seconds</span>}
      <span className="small muted">{refreshing ? 'Checking current prices…' : (model.live ? 'Live rates · ' : 'Saved rates · ') + model.readAt}</span>
      <a href={'#/rates?model=' + encodeURIComponent(model.name || model.id)}>Compare rates</a>
      {model.deprecated_at && <Notice tone="warn">{retired ? 'Retired' : 'Retires'} {model.deprecated_at.slice(0, 10)}.{' '}
        {model.replaced_by && <a href={'#/' + modelLink(model.replaced_by)}>Choose {model.replaced_by}</a>}</Notice>}
      {task.busy ? <><div role="status">{progressText(task.progress, 'Preparing…')}</div><Button onClick={task.cancel}>Cancel</Button></> :
        !ready ? <>
          <p>Use <strong>Start with provider</strong> on your computer. Choose {officialProvider} and enter the key in the launcher.</p>
          <a className="btn" href={downloadApp} target="_blank" rel="noreferrer">Open the app to use your key</a>
          <a href={provider.manifest.keyUrl} target="_blank" rel="noreferrer">Get your API key</a>
          <a href={'#/settings?advanced=1&stage=' + (model.kind === 'avatar' ? 'talking-photo' : 'image')}>Connect an existing runner</a>
        </> : <>
          {!pending && error && <p className="small">{error}</p>}
          <Button variant="primary" onClick={start} disabled={!resume && (!!pending || retired || !cost || !!error || refreshing)}>
            {resume ? 'Resume job' : 'Generate'}</Button>
        </>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      {task.warning && <Notice tone="warn">{task.warning}</Notice>}
      {pending && !task.busy && <Notice tone="warn">
        {pending.ticket ? 'This job may still finish and be charged. ' : 'The last request may have been sent. Check the provider history before paying again. '}
        {!same && <a href={'#/' + modelLink(pending.model)}>Open pending job</a>}
        <Button onClick={() => {
          if (window.confirm('Forget this local reference? The provider may still complete the job and charge you.')) {
            void forgetJob(pending).then(() => change()).catch(() => warn('Could not remove this job.'));
          }
        }}>Forget request</Button>
      </Notice>}
      <p className="small muted">Your prompt and references go to {officialProvider}. Uploaded files stay in your account until deleted. Cancel stops waiting. Accepted jobs may still be charged.</p>
      <a href="#/settings">Choose a local model or another service</a>
    </section>
  </div>;
}

function OpenModel({ model, refreshing }: { model: ImagineModel; refreshing: boolean }) {
  const [draft, open] = useState<Draft>();
  const [previous, restore] = useState<Output>();
  const [pending, change] = useState<Pending>();
  const [error, fail] = useState('');
  useEffect(() => {
    let active = true;
    void Promise.all([get<Draft>(draftKey(model.id)), get<Output>(resultKey(model.id)), pendingJob()])
      .then(([saved, output, job]) => {
        if (!active) return;
        restore(output);
        change(job);
        open(saved ?? blank(model));
      }).catch(() => fail('Enable site storage to keep your drafts and recover paid requests before using this tool.'));
    return () => { active = false; };
  }, [model.id]);
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!draft) return <Loading label="Opening saved settings"/>;
  return <ModelForm {...{ model, previous, pending, change, refreshing }} initial={draft}/>;
}

function lastChoice() {
  try { return localStorage.getItem(lastModel); } catch { return null; }
}
export function ImaginePage() {
  const { query } = useRoute();
  const [models, setModels] = useState(savedImagineModels);
  const [refreshing, setRefreshing] = useState(true);
  const [last] = useState(lastChoice);
  const requested = query.get('model');
  const category = query.get('kind');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void loadImagineModels({ credentials: {}, signal }).then(fresh => {
      if (!signal.aborted) setModels(fresh);
    }).catch(() => { /* The dated catalogue stays visible. */ })
      .finally(() => { if (!signal.aborted) setRefreshing(false); });
    return () => controller.abort();
  }, []);
  const wanted = requested || (!category && last);
  const stored = models.find(m => m.id === wanted);
  const kind = stored?.kind ?? models.find(m => m.kind === category)?.kind ?? 'image';
  const choices = models.filter(m => m.kind === kind);
  const model = stored ?? choices.find(m => !m.deprecated_at) ?? choices[0];
  return <Page className="model-studio" title="Model studio"
    intro="Make or improve images, videos and talking portraits using your own key."
    actions={<a href="#/rates">Models and rates</a>}>
    {requested && !stored && !refreshing && <Notice tone="warn">That model is no longer listed. Choose an available model below.</Notice>}
    <div className="model-picker">
      <Field label="What do you want to do?"><select className="input" value={kind} onChange={e => go('imagine?kind=' + e.target.value)}>
        {Object.entries(labels).filter(([key]) => models.some(m => m.kind === key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></Field>
      <Field label={'Model · ' + officialProvider}><select className="input" value={model?.id ?? ''} onChange={e => go(modelLink(e.target.value))}>
        {choices.map(m => <option key={m.id} value={m.id}>{m.name || m.id}{m.deprecated_at ? ' · Retiring' : ''}</option>)}
      </select></Field>
    </div>
    {model ? <OpenModel model={model} key={model.id} refreshing={refreshing}/> : <Notice tone="warn">No models available. Check your connection and reopen this page.</Notice>}
  </Page>;
}
