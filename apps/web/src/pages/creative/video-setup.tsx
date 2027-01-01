import { Button } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { cancelVideoInstall, inspectVideo, installVideo, type VideoStatus } from '../../lib/local-video.ts';
import { useApp } from '../../services.tsx';
import { messageOf } from '../common/use-task.ts';

/** Both shot editors use the same local video package. Rejoin a download after leaving either page. */
export function useVideoSetup(active: boolean) {
  const app = useApp();
  const provider = app.providers.find(p => p.imageRunner && !p.imageRunner.keyVariable);
  const runner = provider?.imageRunner;
  const { origin = '', token = '' } = app.credentialsFor(provider?.manifest.id ?? '');
  const [status, report] = useState<VideoStatus>();
  const [error, fail] = useState('');
  const [progress, show] = useState<number>();
  const [action, setAction] = useState<'start' | 'stop'>();
  const request = useRef<AbortController | null>(null);
  const started = useRef<{ origin:string; token:string; status:VideoStatus } | null>(null);
  const [retry, check] = useState(0);
  const refresh = () => check(n => n + 1);
  useEffect(() => {
    report(undefined);
    if (action) return;
    show(undefined);
    if (!active || !origin || !token || !runner) return;
    const control = new AbortController();
    const { signal } = control;
    const inspect = async () => {
      const credentials = { origin, token };
      const download = started.current;
      started.current = null;
      let current = download?.origin === origin && download.token === token
        ? download.status : await inspectVideo(credentials, signal);
      signal.throwIfAborted();
      report(current);
      while (current.installing) {
        const device = await runner.status({ credentials, signal });
        signal.throwIfAborted();
        if (device.error) throw Error('The video download stopped. Check your connection and free space, then try again.');
        if (!device.installing) {
          current = await inspectVideo(credentials, signal);
          signal.throwIfAborted();
          report(current);
          if (!current.installing) break;
        }
        show(device.progress);
        await new Promise(resolve => setTimeout(resolve, 1500));
        signal.throwIfAborted();
      }
    };
    void inspect().catch(e => { if (!signal.aborted) fail(messageOf(e)); });
    return () => control.abort();
  }, [active, origin, token, retry, runner, action]);

  const change = async (operation: 'start' | 'stop') => {
    request.current?.abort();
    const control = new AbortController();
    request.current = control;
    setAction(operation);
    fail('');
    try {
      if (operation === 'stop') await cancelVideoInstall({origin, token});
      else {
        const status = await installVideo({origin, token}, control.signal);
        if (!control.signal.aborted) started.current = {origin,token,status};
      }
    } catch (e) { if (!control.signal.aborted) fail(messageOf(e)); }
    finally { if (request.current === control) { request.current = null; setAction(undefined); refresh(); } }
  };
  const transferring = !!(action || status?.installing);
  const ready = !!(token && status?.ready && status.installed && !transferring);
  const setup = <div className="pg-stack">
    <strong>{status?.name ?? 'Local video'} · Free {status && <span className="small muted">· {status.gb} GB · {status.license}</span>}</strong>
    {error && <p role="alert">{error}</p>}
    {app.checking || token && !status && !error && !action ? <p role="status">Checking your computer…</p>
      : !token ? <p>Open the desktop studio to make video with a local model. <a href="#/settings?stage=image&kind=video">Connect this computer</a></p>
      : transferring ? <div className="pg-row">
          <span role="status">{action === 'stop' ? 'Stopping download…' : 'Downloading video model…'}</span>
          <progress aria-label="Video download progress" value={progress} max={100} />
          {error && <Button onClick={() => { fail(''); refresh(); }}>Check again</Button>}
          <Button disabled={action === 'stop'} onClick={() => void change('stop')}>Cancel download</Button>
        </div>
      : !ready ? <>
          <p>{status?.reason} Requires 24 GB of shared memory, or 16 GB of memory and 12 GB of video memory.</p>
          <div className="pg-row">
            {status?.canInstall && !status.installed && <Button onClick={() => void change('start')}>Download video model · {status.gb} GB</Button>}
            <Button onClick={() => { fail(''); refresh(); }}>Check again</Button>
          </div>
        </> : <p className="small muted">Ready on this device. Your description stays on this computer.</p>}
  </div>;
  return { pair: { origin, token }, status, ready, setup, transferring, refresh: () => { fail(''); refresh(); } };
}
