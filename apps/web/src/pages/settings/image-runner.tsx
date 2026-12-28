import type { ImageRunner, ImageRunnerStatus, ProviderAdapter } from '@openheygen/contracts';
import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';

export function ImageRunnerConnection({ provider, runner }: { provider: ProviderAdapter; runner: ImageRunner }) {
  const app = useApp(); const id = provider.manifest.id; const saved = app.credentialsFor(id);
  const [token, setToken] = useState(saved.token ?? '');
  const [status, setStatus] = useState<ImageRunnerStatus>();
  const [accepted, setAccepted] = useState(''); const task = useTask();
  const local = !runner.keyVariable; const recommendation = status?.recommendation;
  const ready = app.isReady(provider);

  function activate(s: ImageRunnerStatus, model: string) {
    const enabled = app.providers.flatMap((p) => {
      const source = p.imageRunner;
      if (!source) return [];
      return (source.keyVariable ? s.providers.includes(source.provider) : s.comfy) ? [source.provider] : [];
    });
    app.setCredentials(id, { token, model, enabled: enabled.join(',') }, false);
  }

  function refresh(install = false) {
    void task.run(async ({ signal }) => {
      const ctx = { credentials: { token }, signal };
      if (install && recommendation) {
        await runner.install(recommendation.id, accepted === recommendation.id, ctx);
        setAccepted('');
      }
      const s = await runner.status(ctx);
      if (signal.aborted) return;
      setStatus(s);
      const suggested = s.recommendation?.installed ? s.recommendation.name : '';
      const current = saved.model && s.models.includes(saved.model) ? saved.model : '';
      const downloaded = install || status?.installing;
      activate(s, (downloaded && suggested) || current || suggested || s.models[0] || '');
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
    task.cancel(); setToken(''); setStatus(undefined); setAccepted(''); app.setCredentials(id, {}, false);
  }
  return <div className="pg-stack pg-runner">
    <p className="small">{local ? <>Start ComfyUI. Set <code>COMFYUI_DIR</code> to its folder before downloading a model.</> :
      <>Set <code>{runner.keyVariable}</code> in your terminal. <a href={provider.manifest.keyUrl} target="_blank" rel="noopener noreferrer">Get an API key</a>.</>} From the project folder, run <code>npm ci --prefix runtime</code> once, then <code>node runtime/server.mjs</code>.</p>
    {!saved.token ? <Field label="Pairing token" help="Paste the token printed by the image runner. It clears on reload.">
      <input className="input" type="password" value={token} autoComplete="off" spellCheck={false} disabled={task.busy} onChange={(e) => setToken(e.target.value.trim())} /></Field> : null}
    <div className="pg-row"><Button disabled={!token || task.busy} onClick={() => refresh()}>{saved.token ? 'Refresh status' : 'Connect image runner'}</Button>
      {saved.token ? <Button variant="quiet" onClick={forget}>Disconnect</Button> : null}</div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {status && local ? <>
      <dl className="pg-facts"><dt>Hardware</dt><dd>{status.gpu} · {status.memoryGB} GB RAM{status.vramGB ? ' · ' + status.vramGB + ' GB VRAM' : ''}</dd>
        <dt>Free space</dt><dd>{status.diskGB === null ? 'Unknown' : status.diskGB + ' GB'}</dd>
        <dt>ComfyUI</dt><dd>{status.comfy ? 'Connected' : 'Start ComfyUI, then refresh status.'}</dd></dl>
      {status.models.length ? <Field label="Installed checkpoint"><select className="input" disabled={task.busy || status.installing} value={saved.model} onChange={(e) => activate(status, e.target.value)}>
        {status.models.map((name) => <option key={name}>{name}</option>)}</select></Field> : null}
      <div className="pg-model">
        <b>{recommendation ? 'Suggested checkpoint' : 'Model guidance'}</b>
        {recommendation ? <span>{recommendation.name} · {recommendation.gb} GB · <a href={recommendation.url} target="_blank" rel="noopener noreferrer">{recommendation.license}</a></span> : null}
        <p className="small muted">{status.reason}</p>
        {status.installing ? <div role="status">Downloading model · {Math.round(status.progress)}%<progress aria-label="Download progress" max={100} value={status.progress} /></div>
          : recommendation?.installed ? <span>Installed</span> : recommendation ? <>
            <label className="pg-choice"><input type="checkbox" checked={accepted === recommendation.id} onChange={(e) => setAccepted(e.target.checked ? recommendation.id : '')} />I accept the model license and agree to download this checkpoint.</label>
            <Button disabled={task.busy || status.diskGB === null || accepted !== recommendation.id} onClick={() => refresh(true)}>Download model</Button>
          </> : null}
        {status.error ? <Notice tone="danger">{status.error}</Notice> : null}
      </div>
    </> : null}
    {status && !ready && !local ? <Notice tone="warn">The runner needs {runner.keyVariable}. Set it and restart the runner, then reconnect.</Notice> : null}
    {ready ? <a href="#/creative/image">Create an image</a> : null}
  </div>;
}
