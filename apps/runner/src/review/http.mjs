import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Hono } from 'hono';
import { bearerAuth } from 'hono/bearer-auth';
import { bodyLimit } from 'hono/body-limit';
import { getSignedCookie, setSignedCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { identify } from '../media.mjs';
import { clean, reviewStorage, validId } from './storage.mjs';

const derive = promisify(scrypt);
const unavailable = 'This review link has expired or was withdrawn. Ask the sender for a new link.';
const maxVideo = 512 * 1024 ** 2;
const player = join(import.meta.dirname,'player');
const required = (value, message, status=400) => {
  if (!value) throw new HTTPException(status,{message});
};
export function originOf(value) {
  try {
    const url = new URL(value);
    if (url.origin !== value || !/^[a-z0-9.\-\[\]:]+$/i.test(url.hostname)) return;
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname))) return url.origin;
  } catch { /* invalid */ }
}
async function json(c) {
  required(c.req.header('content-type')?.split(';')[0] === 'application/json','Send the details as JSON.',415);
  const body = await c.req.json().catch(() => null);
  required(body && typeof body === 'object' && !Array.isArray(body),'Check the details and try again.');
  return body;
}
async function metadata(body, now) {
  const title = clean(body.title,180);
  required(title && clean(body.source,200) && ['video/mp4','video/webm'].includes(body.mime) &&
    Number.isFinite(body.seconds) && body.seconds > 0 && body.seconds <= 86400,
    'Choose an exported MP4 or WebM with a known duration.');
  required(!body.embed || originOf(body.embed),'Enter the exact website origin for embedding.');
  required(body.expires == null || Number.isSafeInteger(body.expires) && body.expires > now,'Choose an expiry in the future.');
  required(['off','open','moderated'].includes(body.comments),'Choose how to handle feedback.');
  required(typeof body.captions === 'string' && body.captions.length <= 500000 &&
    (!body.captions || body.captions.startsWith('WEBVTT')),'Check the captions or turn them off before sharing.');
  required(typeof body.password === 'string' && (!body.password || (body.password.length >= 8 && body.password.length <= 128)),
    'Choose a password with 8 to 128 characters.');
  const id = randomUUID();
  const secret = body.password ? (await derive(body.password,id,32)).toString('hex') : null;
  return {id,title,source:clean(body.source,200),mime:body.mime,seconds:body.seconds,captions:body.captions,
    secret,expires:body.expires ?? null,embed:body.embed || null,download:body.download === true,comments:body.comments,created:now};
}

// Keep videos on disk. ServeStatic handles byte ranges without buffering them in memory.
async function receive(req,path,row) {
  required(req.body && req.headers.get('content-type')?.split(';')[0] === row.mime,'Upload the selected video.');
  const length = req.headers.get('content-length');
  required(Number(length) <= maxVideo,'The review limit is 512 MB.',413);
  const file = await open(path,'wx',0o600);
  try {
    let size = 0, header = Buffer.alloc(0);
    for await (const bytes of req.body) {
      size += bytes.byteLength;
      required(size <= maxVideo,'The review limit is 512 MB.',413);
      if (header.length < 32) header = Buffer.concat([header,bytes.subarray(0,32-header.length)]);
      await file.writeFile(bytes);
    }
    required(!req.signal.aborted && (length === null || size === Number(length)),'The upload was interrupted. Try again.');
    required(size > 32 && identify(header,'video')?.mime === row.mime,'The file does not match its video format.');
  } catch (error) {
    await rm(path,{force:true});
    throw error;
  } finally { await file.close(); }
}

export function createReview({origin,studio,token,directory,now=Date.now}) {
  required(originOf(origin) && originOf(studio) && studio !== origin && token?.length >= 32,'Check the private review settings.');
  mkdirSync(directory,{recursive:true,mode:0o700});
  const store = reviewStorage(join(directory,'review.sqlite'));
  const app = new Hono();
  const sessionKey = randomBytes(32).toString('hex');
  const secure = origin.startsWith('https:');
  const limits = new Map();
  const mediaPath = row => join(directory,row.id + (row.mime === 'video/mp4' ? '.mp4' : '.webm'));
  function limit(key,max) {
    let bucket = limits.get(key);
    if (!bucket || now() >= bucket.until) {
      bucket = {count:0,until:now()+60000};
      limits.set(key,bucket);
    }
    required(++bucket.count <= max,'Too many requests. Try again in a minute.',429);
  }
  function find(c,live=false) {
    const row = store.get(c.req.param('id'));
    required(row && (!live || row.state === 'live' && (!row.expires || row.expires > now())),unavailable,404);
    return row;
  }
  app.onError((error,c) => {
    if (error instanceof HTTPException) return c.json({error:error.status === 401 ? 'Check your access code or password.' : error.message},error.status);
    return c.json({error:'The review service could not finish. Check available disk space and try again.'},500);
  });
  app.use('*',secureHeaders({xFrameOptions:false,strictTransportSecurity:secure}));
  app.use('*',async (c,next) => {
    c.header('Cache-Control','private, no-store');
    c.header('X-Robots-Tag','noindex, nofollow');
    const host = c.req.header('host') || new URL(c.req.url).host;
    required(host === new URL(origin).host,'Unexpected review address.',403);
    const from = c.req.header('origin');
    required(!from || from === (c.req.path.startsWith('/manage') ? studio : origin),'This website is not allowed.',403);
    await next();
  });
  for (const name of ['viewer.mjs','played.mjs','moments.mjs','viewer.css','NOTICE.txt']) {
    app.get('/player/'+name,serveStatic({root:player,path:name}));
  }
  const manage = new Hono();
  manage.use('*',cors({origin:studio,allowHeaders:['Authorization','Content-Type'],allowMethods:['GET','POST','DELETE','PUT']}));
  manage.use('*',bearerAuth({token}));
  manage.use('*',(c,next) => c.req.method === 'PUT' ? next() : bodyLimit({maxSize:2_100_000})(c,next));
  manage.get('/',c => c.json({links:store.list()}));
  manage.post('/',async c => {
    const row = await metadata(await json(c),now());
    store.create(row);
    return c.json({id:row.id},201);
  });
  // The Studio checks permissions again after transferring the file. Only
  // the final request can make that upload available to guests.
  function publish(c,id) {
    required(!c.req.raw.signal.aborted && store.publish(id,now()),
      'This upload was canceled, expired or already published. Refresh the links.',409);
    return c.json({id,link:store.summary(id)});
  }
  async function upload(c, staged) {
    const row = find(c);
    required(row.state === 'draft','Choose a new link for a different video.',409);
    required(!row.expires || row.expires > now(), 'This link has already expired. Choose a new expiry.',409);
    const path = mediaPath(row);
    await receive(c.req.raw,path,row);
    if (!store.uploaded(row.id)) {
      await rm(path,{force:true});
      return c.json({error:unavailable},409);
    }
    return staged ? c.json({id:row.id}) : publish(c,row.id);
  }
  manage.put('/:id/upload',c => upload(c,true));
  manage.post('/:id/publish',c => publish(c,find(c).id));
  manage.put('/:id',c => upload(c,false));
  manage.get('/:id', c => {
    const row = find(c);
    return c.json({link:store.summary(row.id), stats:store.stats(row), feedback:store.feedback(row.id,true)});
  });
  manage.post('/:id/feedback/:message/reply',async c => {
    const {id,text} = await json(c);
    const row = find(c,true);
    required(row.comments !== 'off','Feedback is disabled.',403);
    required(store.submit(row,{id,text,reply:c.req.param('message')},now(),true),
      'Enter a reply to a published comment. Refresh activity if the thread changed.');
    return c.json({ok:true});
  });
  manage.post('/:id/feedback/:message',async c => {
    const id = find(c).id;
    required(store.moderate(id,c.req.param('message'),(await json(c)).status),'That message is no longer available.',404);
    return c.json({ok:true});
  });
  manage.post('/:id/revoke',c => {
    store.revoke(find(c).id);
    return c.json({ok:true});
  });
  manage.delete('/:id', c => {
    const row = find(c);
    store.revoke(row.id);
    rmSync(mediaPath(row),{force:true});
    store.purge(row.id);
    limits.delete(row.id);
    limits.delete(row.id+'/password');
    limits.delete(row.id+'/events');
    return c.json({ok:true});
  });
  app.route('/manage',manage);

  app.get('/view/:id', c => {
    const row = find(c,true);
    const embed = c.req.query('embed') === '1';
    required(!embed || row.embed,'Embedding is disabled for this link.',403);
    c.header('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors " +
      (embed ? row.embed : "'none'"));
    return serveStatic({root:player,path:'viewer.html'})(c, () => c.notFound());
  });
  const watch = new Hono();
  watch.use('*',bodyLimit({maxSize:64*1024}));
  watch.post('/unlock',async c => {
    const row = find(c,true);
    if (row.secret) {
      limit(row.id+'/password',12);
      const {password} = await json(c);
      required(typeof password === 'string' && password.length <= 128 &&
        timingSafeEqual(Buffer.from(row.secret,'hex'),await derive(password,row.id,32)),'Check the password.',401);
      find(c,true);
      await setSignedCookie(c,'review',row.id+'|'+(now()+43200000),sessionKey,{
        path:'/video/'+row.id+'/',httpOnly:true,sameSite:secure ? 'None':'Strict',secure,partitioned:secure,maxAge:43200,
      });
    }
    return c.json({ok:true});
  });
  watch.use('*',async (c,next) => {
    const row = find(c,true);
    if (row.secret) {
      const grant = await getSignedCookie(c,sessionKey,'review');
      const [id,until] = String(grant).split('|');
      required(id === row.id && Number(until)>now(),'Enter the video password.',401);
      find(c,true);
    }
    c.set('video',row);
    await next();
  });
  watch.get('/details',c => {
    const row = c.get('video');
    return c.json({title:row.title,seconds:row.seconds,download:!!row.download,comments:row.comments,
      remainingMs:row.expires == null ? null : Math.max(0,row.expires-now()),
      captions:!!row.captions, feedback:store.feedback(row.id)});
  });
  watch.get('/captions',c => {
    const row = c.get('video');
    required(row.captions,'There are no published captions.',404);
    return c.body(row.captions,200,{'Content-Type':'text/vtt; charset=utf-8'});
  });
  watch.get('/media',async c => {
    const row = c.get('video');
    const attempt = c.req.query('download');
    if (attempt !== undefined) {
      required(row.download && validId(attempt),'This video is only available for viewing.',403);
      c.header('Content-Disposition','attachment; filename="video.'+(row.mime === 'video/mp4' ? 'mp4':'webm')+'"');
    }
    return serveStatic({path:mediaPath(row),onFound:() => {
      if (attempt && c.req.method === 'GET') store.action(row.id,attempt,'download');
    }})(c,() => c.notFound());
  });
  watch.post('/feedback',async c => {
    const row = find(c,true);
    required(row.comments !== 'off','Feedback is disabled.',403);
    limit(row.id,100);
    const body = await json(c);
    required(store.submit(find(c,true),body,now()),'Check the timestamp, message or reply, then try again.');
    return c.json({pending:row.comments === 'moderated'});
  });
  watch.post('/event', async c => {
    const body = await json(c), row = find(c,true);
    limit(row.id+'/events',1800);
    if (body.kind === 'copy' && validId(body.id)) store.action(row.id,body.id,'copy');
    else required(body.kind === 'play' && store.update(row,body),'Invalid playback details.');
    return c.json({ok:true});
  });
  app.route('/video/:id',watch);
  return {app,close:store.close};
}
