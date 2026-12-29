import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** A static host cannot send headers, so the policy ships inside the page. Only for builds: dev needs inline scripts. */
const csp = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self' blob: data:",
  "img-src 'self' blob: data:", "media-src 'self' blob: data: https:",
  // Users may add their own https endpoint, so any https host is allowed. Scripts are not.
  "connect-src 'self' blob: data: https: wss://api.simli.ai http://127.0.0.1:* http://localhost:*",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');
const cspPlugin: Plugin = {
  name: 'openheygen-csp', apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' }],
};
// Serve only the interactive notebook and its notices, with the same paths in dev and Pages.
const notebooks: Plugin = {
  name: 'studio-notebook',
  configureServer(server) {
    for (const name of notebookFiles) {
      server.middlewares.use('/notebooks/' + name, (_req, res) => {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', 'attachment; filename="' + name + '"');
        res.end(readNotebook(name));
      });
    }
  },
  generateBundle() {
    for (const name of notebookFiles) {
      this.emitFile({ type: 'asset', fileName: 'notebooks/' + name, source: readNotebook(name) });
    }
  },
};
const notebookFiles = ['Studio-Colab.ipynb', 'LICENSE-colab.txt', 'NOTICE-colab.txt'];
const readNotebook = (name: string) => readFileSync(new URL('../../runtime/' + name, import.meta.url));

export default defineConfig({ base: './', plugins: [react(), cspPlugin, notebooks], server: { host: '127.0.0.1', port: 5183 }, build: { target: 'es2023' } });
