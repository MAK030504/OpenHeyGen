import { readFileSync } from 'node:fs';
import { zipSync } from 'fflate';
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

// Keep local config, private credentials and installed modules out of the connector.
function connectorFiles() {
  const files:Record<string,Uint8Array> = {
    LICENSE:readFileSync(new URL('../../LICENSE',import.meta.url)),
    'openheygen-mcp.mjs':readFileSync(new URL('./public/openheygen-mcp.mjs',import.meta.url)),
  };
  for (const file of ['main.mjs','tools.mjs','oauth.mjs','checks.mjs','transport.check.mjs','package.json',
    'LICENSE-sdk.txt','LICENSE-jose.txt','LICENSE-zod.txt']) {
    files[file]=readFileSync(new URL('../runner/mcp/'+file,import.meta.url));
  }
  return zipSync(files);
}
const connector:Plugin = {
  name:'studio-mcp-connector',
  configureServer(server) {
    server.middlewares.use('/studio-mcp.zip',(_req,res)=>{
      res.setHeader('Content-Type','application/zip');
      res.setHeader('Content-Disposition','attachment; filename="studio-mcp.zip"');
      res.end(connectorFiles());
    });
  },
  generateBundle() {
    this.emitFile({type:'asset',fileName:'studio-mcp.zip',source:connectorFiles()});
  },
};

// Dependencies installed for the build (e.g. Lightning CSS) must stay out
// of the application. Check the resolved modules, including worker chunks.
function requireCredits(): Plugin {
  return {
    name: 'openheygen-package-credits',
    apply: 'build',
    generateBundle(_, bundle) {
      const text = readFileSync(new URL('./public/third-party-notices.txt', import.meta.url), 'utf8');
      const credited = new Set(Array.from(text.matchAll(/^(\S+) \d[\w.+-]* \([^)]+\)$/gm), match => match[1]));
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of chunk.moduleIds) {
          const parts = id.replaceAll('\\', '/').split('/node_modules/');
          if (parts.length < 2) continue;
          const name = parts.at(-1)?.match(/^((?:@[^/]+\/)?[^/?]+)/)?.[1];
          if (name && !name.startsWith('@openheygen/') && !credited.has(name))
            this.error('Review the licence and add credits for ' + name + ' in ' + chunk.fileName);
        }
      }
    },
  };
}

export default defineConfig({
  base: './', plugins: [react(), cspPlugin, notebooks, connector, requireCredits()],
  worker: { plugins: () => [requireCredits()] },
  server: { host: '127.0.0.1', port: 5183 }, build: { target: 'es2023' },
});
