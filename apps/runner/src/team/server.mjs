/** Same origin only. A shared deployment terminates TLS in a proxy preserving Host and Origin.
 * TEAM_URL=https://studio.example.org node apps/runner/src/team/server.mjs */
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { normaliseOrigin } from '../config.mjs';
import { RunnerError } from '../errors.mjs';
import { serveStatic } from '../static.mjs';
import { createService } from './service.mjs';
import { prune, requireThat } from './workspace.mjs';

const reply = (res,status,data) => {
  res.writeHead(status,{'Content-Type':'application/json'});
  res.end(JSON.stringify(data ?? null));
};

export async function teamServer({db,origin,secret,webRoot}) {
  const api = await createService({db,origin,secret});
  const host = new URL(origin).host;
  async function handle(req,res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','no-referrer');
    requireThat(req.headers.host===host,'Use the configured team address.',403);
    const path = req.url.split('?')[0];
    if (!path.startsWith('/team/') && !path.startsWith('/api/auth/')) {
      requireThat(['GET','HEAD'].includes(req.method),'This address only serves studio files.',405);
      // Tells the page that a team service answers here. The public website has none to ask.
      res.setHeader('set-cookie','ov-team=1; Path=/; SameSite=Strict');
      return serveStatic(webRoot,path,req,res);
    }
    requireThat(req.method==='POST' && req.headers.origin===origin,'Open your team workspace first.',403);
    requireThat(/^application\/json\b/i.test(req.headers['content-type'] ?? ''),'Send a JSON request.',415);
    const limit = ['/team/create','/team/save'].includes(path) ? 64*1024*1024 : path.startsWith('/team/podcast/') ? 16*1024*1024 : 320*1024;
    const pieces = [];
    let size = 0;
    for await (const chunk of req.iterator({destroyOnReturn:false})) {
      size += chunk.length;
      requireThat(size<=limit,'This project is too large. Reduce its media to fit a 64 MB project file.',413);
      pieces.push(chunk);
    }
    let data;
    try { data = JSON.parse(Buffer.concat(pieces).toString()); } catch { /* rejected below */ }
    requireThat(data && typeof data==='object' && !Array.isArray(data),'This request was incomplete. Please try again.');
    const headers = new Headers({'content-type':'application/json',origin,host,'x-team-address':req.socket.remoteAddress});
    if (req.headers.cookie) headers.set('cookie',req.headers.cookie);
    const result = await api({path,headers,data});
    if (result instanceof Response) {
      const cookies = result.headers.getSetCookie();
      if (cookies.length) res.setHeader('set-cookie',cookies);
      if (!result.ok) return reply(res,result.status,await result.json().catch(()=>({message:'Check your account details and try again.'})));
      // Never return session tokens to client scripts.
      return reply(res,200,{ok:true});
    }
    reply(res,200,result);
  }
  const server = createServer((req,res)=>void handle(req,res).catch(e=>{
    if (res.headersSent || res.destroyed) return res.destroy();
    if (!req.complete) { req.resume(); res.setHeader('Connection','close'); }
    if (e instanceof RunnerError) return reply(res,e.status,{message:e.message});
    if (e?.name==='APIError' && e.statusCode<500) return reply(res,e.statusCode,{message:e.body?.message || 'Check your team and account details.'});
    reply(res,500,{message:'The workspace could not save this change. Refresh your team and try again.'});
  }));
  const cleanup = setInterval(()=>prune(db),3600_000).unref();
  server.on('close',()=>clearInterval(cleanup));
  return server;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port = Number(process.env.TEAM_PORT || 7421);
  const origin = normaliseOrigin(process.env.TEAM_URL || 'http://127.0.0.1:'+port);
  const folder = resolve(process.env.TEAM_DATA || join(homedir(),'.openheygen','teams'));
  mkdirSync(folder,{recursive:true,mode:0o700});
  const secretFile = join(folder,'session-secret');
  try { writeFileSync(secretFile,randomBytes(48).toString('hex'),{flag:'wx',mode:0o600}); }
  catch(e) { if (e.code!=='EEXIST') throw e; }
  const secret = readFileSync(secretFile,'utf8');
  const db = new DatabaseSync(join(folder,'team.sqlite'));
  const webRoot = fileURLToPath(new URL('../../../web/dist',import.meta.url));
  const server = await teamServer({db,origin,secret,webRoot});
  server.listen(port,'127.0.0.1',()=>console.log('Open your team workspace at '+origin+'/#/account'));
  server.on('close',()=>db.close());
}
