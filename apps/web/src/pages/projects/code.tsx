import { renderProject } from '@openheygen/studio-core';
import { Button, Modal } from '@openheygen/ui-theme';
import { lazy, Suspense, useEffect, useState } from 'react';
import { go } from '../../router.ts';
import { useApp } from '../../services.tsx';
import { importProject } from './project-file.ts';
import { checkBrand } from './developer/permissions.ts';

const LocalConsole=lazy(()=>import('./developer/console.tsx'));

export function CodeAccess() {
  const { store } = useApp(); const [enabled, enable] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const stop = new AbortController();
    const api = {
      async projects() {
        stop.signal.throwIfAborted();
        return (await store.projects.list()).filter(p => !p.trashedAt).map(({ id, title }) => ({ id, title }));
      },
      async importCopy(text: string) {
        stop.signal.throwIfAborted();
        return (await importProject(store, text)).project.id;
      },
      async render(id: string, onProgress?: (fraction: number) => void) {
        stop.signal.throwIfAborted();
        const project = await store.projects.get(id);
        if (!project || project.trashedAt) throw Error('Choose an active project.');
        await checkBrand(store,project);
        stop.signal.throwIfAborted();
        return renderProject({ store, project, signal: stop.signal, onProgress });
      }
    };
    const browser = window as Window & { openHeyGen?: typeof api };
    browser.openHeyGen = api;
    return () => { stop.abort(); delete browser.openHeyGen; };
  }, [store, enabled]);
  return <Modal title="Make videos from code" open onClose={() => go('projects')} width={650}>
    <div className="ov-stack" style={{minWidth:0,overflowWrap:'anywhere'}}>
      <p>Automate a Studio export, or let another app request an editable video draft.</p>
      <a href="#/mcp">Connect an agent</a>
      <Suspense fallback={<p role="status">Opening local app access…</p>}><LocalConsole /></Suspense>
      <h3>Run a trusted script in this tab</h3>
      <p>Enable the browser API for trusted scripts in this tab. Closing this window stops rendering and disables the API. Only run code you trust.</p>
      <Button onClick={() => enable(!enabled)}>{enabled ? 'Disable browser API' : 'Enable browser API'}</Button>
      <p>Use the developer console to render a project with finished takes. The result includes a video Blob. Generation stays in Studio.</p>
      <pre style={{whiteSpace:'pre-wrap'}}>{'const api = window.openHeyGen\nconst projects = await api.projects()\nconst result = await api.render(projects[0].id, console.log)\nresult.blob'}</pre>
      <p>To add a project from a trusted JSON file, call <code>await api.importCopy(jsonText)</code>. It returns a new project ID.</p>
    </div>
  </Modal>;
}
