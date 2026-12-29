import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bearerAuth } from 'hono/bearer-auth';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { check, LIMIT, Problem } from './queue.mjs';

function json(raw) {
  try { return JSON.parse(raw); } catch { throw new Problem('Send valid JSON.'); }
}

export function routes({origin, token, jobs, conn}) {
  const app = new Hono();
  const limit = maxSize => bodyLimit({maxSize,onError:c=>c.json({error:'File is too large.'},413)});
  app.onError((error,c) => {
    if (error instanceof HTTPException) return error.getResponse();
    if (error instanceof Problem) return c.json({error:error.message},error.status);
    return c.json({error:'The request failed. Check your connection and try again.'},500);
  });
  app.use('*',async (c,next) => {
    c.header('Cache-Control','no-store');
    c.header('X-Content-Type-Options','nosniff');
    c.header('Referrer-Policy','no-referrer');
    c.header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
    const host = c.req.header('host') ?? new URL(c.req.url).host;
    check(['127.0.0.1:5279','localhost:5279'].includes(host),'Use the local delivery service.',403);
    await next();
  });
  app.get('/dropbox/callback',async c => {
    await conn.accept(new URL(c.req.url).searchParams);
    return c.text('Dropbox connected. Close this tab and return to Integrations.');
  });
  // A reverse proxy may forward signed requests here. Do not expose admin or OAuth routes.
  app.post('/incoming/:id',limit(8192),async c =>
    c.json(jobs.incoming(c.req.param('id'),new Uint8Array(await c.req.arrayBuffer()),c.req.header()),202));
  app.use('*',async (c,next)=>{
    check(c.req.header('origin') === origin, 'Open your trusted studio first.',403);
    if (c.req.method==='OPTIONS') c.header('Access-Control-Allow-Private-Network','true');
    await next();
  });
  app.use('*',cors({origin,allowHeaders:['Authorization','Content-Type','X-Delivery'],allowMethods:['GET','POST','DELETE']}));
  const deny = {message:{error:'Pair again using the code in the delivery window.'}};
  app.use('*',bearerAuth({token,noAuthenticationHeader:deny,invalidAuthenticationHeader:deny,invalidToken:deny}));
  app.get('/state',c=>c.json({...conn.settings(),...jobs.list()}));
  app.post('/dropbox',async c=>c.json(await conn.authorize()));
  app.delete('/dropbox',async c=>{
    jobs.disconnect(); await conn.revoke(); return c.json({ok:true});
  });
  app.post('/rules',async (c,next)=>limit(c.req.header('x-delivery') ? LIMIT : 8192)(c,next),async c=>{
    const header = c.req.header('x-delivery');
    if (header) {
      const config = json(Buffer.from(header,'base64url').toString('utf8'));
      return c.json(jobs.create(config,new Uint8Array(await c.req.arrayBuffer())),201);
    }
    return c.json(jobs.create(json(await c.req.text())),201);
  });
  app.delete('/rules/:id',c=>{ jobs.remove(c.req.param('id')); return c.json({ok:true}); });
  app.post('/rules/:id',c=>{ jobs.enable(c.req.param('id')); return c.json({ok:true}); });
  app.delete('/runs/:id',async c=>{ await jobs.cancel(c.req.param('id')); return c.json({ok:true}); });
  app.post('/runs/:id',c=>{ jobs.retry(c.req.param('id')); return c.json({ok:true}); });
  return app;
}
