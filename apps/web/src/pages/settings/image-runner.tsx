import { ProviderError, type ImageRunner, type ImageRunnerStatus, type ProviderAdapter } from '@openheygen/contracts';
import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { installed } from '../../lib/device.ts';
import { DownloadModel, ProviderStart } from './image-setup.tsx';

export function ImageRunnerConnection({ provider, runner }: { provider: ProviderAdapter; runner: ImageRunner }) {
  const app = useApp(); const id = provider.manifest.id; const saved = app.credentialsFor(id);
  const [token, setToken] = useState(saved.token ?? '');
  const [status, setStatus] = useState<ImageRunnerStatus>();
  const [requested, setRequested] = useState('');
  const task = useTask();
  const local = !runner.keyVariable; const recommendation = status?.recommendation;
  const ready = app.isReady(provider);

  function activate(s: ImageRunnerStatus, model: string) {
    app.connectDevice(s,{token,origin:saved.origin!}, model);
  }

  function refresh(install = false, accepted = false) {
    void task.run(async ({ signal }) => {
      const ctx = { credentials: { token,origin:saved.origin! }, signal };
      if (install && recommendation) {
        await runner.install(recommendation.id, accepted, ctx);
        setRequested(recommendation.name);
      }
      const s = await runner.status(ctx).catch((error:unknown)=>{
        if (!signal.aborted && error instanceof ProviderError && error.code==='auth') {
          setToken(''); setStatus(undefined); setRequested('');
          if (saved.token) app.setCredentials(id,{},false);
        }
        throw error;
      });
      if (signal.aborted) return;
      setStatus(s);
      const suggested = installed(s);
      const current = saved.model && s.models.includes(saved.model) ? saved.model : '';
      const target = install ? recommendation?.name : requested;
      if (!s.installing) setRequested('');
      const downloaded = target && !s.error && s.models.includes(target) ? target : '';
      activate(s, downloaded || current || suggested);
    });
  }

  useEffect(() => {
    if (saved.token) refresh();
  }, []);
  useEffect(() => {
    if (!status?.installing || task.busy || task.error) return;
    const timer = window.setTimeout(refresh, 1500);
    return () => window.clearTimeout(timer);
  }, [status, task.busy, task.error]);

  function forget() {
    task.cancel(); setToken(''); setStatus(undefined); setRequested(''); app.setCredentials(id, {}, false);
  }
  return <div className="pg-stack pg-runner">
    {!local && <div className="pg-row"><a href={provider.manifest.keyUrl} target="_blank" rel="noopener noreferrer">Get your API key</a><a href="#/rates">Compare rates</a></div>}
    {!local && !saved.token && <ProviderStart/>}
    {!saved.token && <details>
      <summary>Start the runner manually</summary>
      <p className="small">{local ? <>Start ComfyUI. Set <code>COMFYUI_DIR</code> to its folder before downloading a model.</> :
      <>Set <code>{runner.keyVariable}</code> in your terminal. <a href={provider.manifest.keyUrl} target="_blank" rel="noopener noreferrer">Get an API key</a>.</>} From the project folder, run <code>npm ci --prefix runtime</code> once, then <code>node runtime/server.mjs</code>.</p>
    </details>}
    {!saved.token && <p className="small">Connect only to a runner you started. Allow local network access in your browser if asked. To skip this permission, open the studio on your computer.</p>}
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {!saved.token ? <Field label="Pairing token" help="Paste the token printed by the image runner. It clears on reload.">
      <input className="input" type="password" value={token} autoComplete="off" spellCheck={false} disabled={task.busy} onChange={(e) => setToken(e.target.value.trim())} /></Field> : null}
    <div className="pg-row"><Button disabled={!token || task.busy} onClick={() => refresh()}>{saved.token ? 'Refresh status' : 'Connect image runner'}</Button>
      {saved.token ? <Button variant="quiet" onClick={forget}>Disconnect</Button> : null}</div>
    {status && local ? <>
      <dl className="pg-facts"><dt>Hardware</dt><dd>{status.gpu} · {status.memoryGB} GB RAM{status.vramGB ? ' · ' + status.vramGB + ' GB VRAM' : ''}</dd>
        <dt>Free space</dt><dd>{status.diskGB === null ? 'Unknown' : status.diskGB + ' GB'}</dd>
        <dt>ComfyUI</dt><dd>{status.comfy ? 'Connected' : 'Start ComfyUI, then refresh status.'}</dd></dl>
      {status.models.length ? <Field label="Installed checkpoint"><select className="input" disabled={task.busy || status.installing} value={saved.model} onChange={(e) => activate(status, e.target.value)}>
        {!saved.model && <option value="" disabled>Choose an installed model</option>}
        {status.models.map((name) => <option value={name} key={name}>{name}{/^(sd_xl_base_1\.0|v1-5-pruned-emaonly)\.safetensors$/i.test(name)?' · Usage restrictions':''}</option>)}</select></Field> : null}
      <div className="pg-model">
        <b>{recommendation ? 'Suggested checkpoint' : 'Model guidance'}</b>
        {recommendation ? <span>{recommendation.name} · {recommendation.gb} GB · <a href={recommendation.url} target="_blank" rel="noopener noreferrer">{recommendation.license}</a></span> : null}
        <p className="small muted">{status.reason}</p>
        {status.installing ? <div role="status">Downloading model · {Math.round(status.progress)}%<progress aria-label="Download progress" max={100} value={status.progress} /></div>
          : recommendation?.installed ? <span>Installed</span> : recommendation && status.comfy && status.diskGB !== null ?
            <DownloadModel key={recommendation.id} pick={recommendation} busy={task.busy} install={accepted=>refresh(true,accepted)}/> : null}
        {status.error ? <Notice tone="danger">{status.error}</Notice> : null}
      </div>
    </> : null}
    {status && !ready && !local ? <Notice tone="warn">The runner needs {runner.keyVariable}. Set it and restart the runner, then reconnect.</Notice> : null}
    {ready ? <a href="#/creative/image">Create an image</a> : null}
  </div>;
}
