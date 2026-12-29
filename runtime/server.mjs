import { localModules } from './local-modules.mjs'
import { startDesktop } from './desktop.mjs'
import { createWan } from './workflows/wan.mjs'
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { checkpointDir, install, recommend, installationChoice } from './models.mjs';
import { createProviders } from './providers.mjs';
import { selectModules } from './modules.mjs';

async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw Error('Expected JSON.');
  let size = 0;
  const data = [];
  for await (const chunk of req) {
    if ((size += chunk.length) > 16 * 1024 * 1024) throw Error('Request exceeds 16 MiB.');
    data.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(data).toString()); } catch { throw Error('Invalid JSON.'); }
}

export function runner(token, { modules, env = process.env, ...overrides } = {}) {
  const selected = selectModules(modules);
  const deps = {
    hardware: selected.hardware.detect, checkpointDir,
    ...createProviders(selected, env),
    install: (model, directory, report, signal) => install(model, directory, report, selected.huggingface.download, signal),
    ...overrides
  };
  const video = createWan(overrides.wan)
  const state = { installing: false, progress: 0 };
  let busy = false;
  let videoJob
  const occupied = () => busy || state.installing || selected.score.busy?.() || videoJob?.until > Date.now()
  const tools = localModules(env, occupied)
  const locked = () => occupied() || tools.busy()
  async function status() {
    const [directory, { comfy, devices, models }] = await Promise.all([deps.checkpointDir(), deps.inventory()]);
    const hw = await deps.hardware(devices, directory);
    const providers = deps.configured();
    if (comfy) providers.unshift('comfyui');
    const result = { ...hw, comfy, models, providers, ...recommend(hw, models), ...state };
    if (providers.includes(deps.preferredProvider)) result.preferredProvider = deps.preferredProvider
    if (deps.desktop) {
      const mode = await deps.desktop.state(comfy)
      if (mode) result.desktop = mode
    }
    return { directory, result };
  }
  const server = createServer(async (req, res) => {
    const reply = (code, obj) => {
      if (res.destroyed) return;
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(obj));
    };
    const origin = req.headers.origin;
    const port = req.socket.localPort;
    if (![ '127.0.0.1:' + port, 'localhost:' + port ].includes(req.headers.host)) return reply(403, { error: 'Use the loopback address.' });
    if (origin) {
      const allowed = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
        || origin === 'https://imagine-art.github.io' || (origin !== 'null' && origin === env.STUDIO_ORIGIN);
      if (!allowed) return reply(403, { error: 'Unrecognized studio origin.' });
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') return reply(204);
    if (!token || req.headers.authorization !== 'Bearer ' + token) return reply(401, { error: 'Enter the pairing token printed by the local runner.' });
    try {
      if (req.url?.startsWith('/imagine/')) {
        const { imagineRequest } = await import('./adapters/imagine-sdk.mjs');
        return await imagineRequest(req, res, env, reply);
      }
      if (req.url === '/start-comfy' && req.method === 'POST')
        return await startDesktop(deps.desktop, origin, await body(req), status, reply)
      if (req.url === '/status' && req.method === 'GET') return reply(200, (await status()).result);
      if (req.method !== 'POST' || !['/local-module', '/local-video', '/install', '/generate', '/score', '/media', '/agent', '/twins', '/live-session'].includes(req.url)) return reply(404, { error: 'Unknown route.' });
      const input = await body(req)
      if (req.url === '/local-module') return reply(200, await tools.request(input))
      if (req.url === '/local-video') {
        const submit = input.action === 'submit'
        if ((submit || input.action === 'install') && locked())
          return reply(409, { error: 'Wait for the current job to finish.' })
        if (submit) busy = true
        try {
          const result = await video(input, { status, install: deps.install, state, locked })
          // Wan submissions return an ID while the graphics card is still busy.
          // Polling renews the reservation. A closed page cannot hold it forever.
          if (submit && result.id) videoJob = {id:result.id, until:Date.now()+180000}
          else if (videoJob && input.id === videoJob.id) {
            if (result.state === 'pending') videoJob.until = Date.now()+180000
            else if (result.state) videoJob = undefined
          }
          return reply(input.action === 'install' ? 202 : 200, result)
        } finally {
          if (submit) busy = false
        }
      }
      if (req.url === '/score') {
        const submit = input.action === 'submit'
        if (submit && locked()) return reply(409, { error: 'Wait for the current job to finish.' })
        if (submit) busy = true
        try { return reply(200, await selected.score.run(input, env)) }
        finally { if (submit) busy = false }
      }
      if (req.url === '/media') return reply(200, await selected.media.run(input, env));
      if (req.url === '/live-session') {
        const { liveSession } = await import('./adapters/live-session.mjs');
        return reply(200, await liveSession(input, env));
      }
      if (req.url === '/twins') {
        const { runTwins } = await import('./adapters/twins.mjs');
        return reply(200, await runTwins(input, env));
      }
      if (req.url === '/agent') return reply(200, await selected.agent.run(input));
      if (req.url === '/install') {
        if (input.id !== 'z-image' && input.acceptLicense !== true) return reply(400, { error: 'Accept the model license before installing.' });
        const { directory, result } = await status();
        const model = installationChoice(result, input);
        if (locked()) return reply(409, { error: 'Wait for the current job to finish.' });
        if (!directory || result.diskGB === null) return reply(409, { error: 'Open ComfyUI Desktop, then restart this app to locate your model folder.' });
        if (!model) return reply(409, { error: 'Refresh the device check before installing.' });
        Object.assign(state, { installing: true, progress: 0, error: undefined });
        void deps.install(model, directory, n => { state.progress = n; })
          .catch(e => { state.error = e?.code === 'ENOSPC' ? 'Free disk space and try the download again.' : (e?.message || 'Connection interrupted. Select Download again to resume.'); })
          .finally(() => { state.installing = false; });
        return reply(202, state);
      }
      if (input.provider === 'comfyui') {
        const { result } = await status();
        input.model ||= result.recommendation?.installed ? result.recommendation.name : '';
        if (!result.comfy || !result.models.includes(input.model)) return reply(409, { error: 'Start ComfyUI and select an installed checkpoint.' });
      } else if (input.confirmed !== true || input.rights !== true) {
        return reply(400, { error: 'Confirm permission to share the description and accept the provider charges before sending.' });
      }
      if (locked()) return reply(409, { error: 'Wait for the current job to finish.' });
      if (res.destroyed) return;
      const controller = new AbortController();
      res.once('close', () => {
        if (!res.writableFinished) controller.abort();
      });
      busy = true;
      try {
        const image = await deps.generate(input, undefined, {
          signal: controller.signal,
          scope: origin,
          onDelivered: done => res.once('finish', done)
        });
        return reply(200, { image });
      }
      catch (error) {
        if (error.unconfirmed) return reply(200, { error: error.message, unconfirmed: true });
        throw error;
      }
      finally { busy = false; }
    } catch (e) { return reply(400, { error: e.message || 'Request failed.' }); }
  });
  server.on('close', () => { void tools.close() })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const token = randomBytes(24).toString('base64url');
  const server = runner(token);
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE' ? 'Port 8789 in use. Pair with the running studio runner or stop it first.' : err.message);
    process.exitCode = 1;
  });
  server.listen(8789, '127.0.0.1', () => {
    console.log('Local image runner · http://127.0.0.1:8789');
    console.log('Paste this private pairing token only into your trusted studio. Ctrl+C revokes it.');
    console.log(token);
  });
}
