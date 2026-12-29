// An opt-in local API. Only copies explicitly sent from Studio enter this workspace.
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {Hono} from 'hono';
import {bearerAuth} from 'hono/bearer-auth';
import {cors} from 'hono/cors';
import {bodyLimit} from 'hono/body-limit';
import {routePath} from 'hono/route';
import {HTTPException} from 'hono/http-exception';
import {identify} from '../../apps/runner/src/media.mjs';
import {apiSchema, inputs, page, revision, scopes} from './contracts.mjs';
import {installJobs} from './jobs.mjs';

const token = () => randomBytes(32).toString('base64url');
const hash = text => createHash('sha256').update(text).digest('hex');
const error = (code,message) => ({error:{code,message}});
const stop = (status,code,message) => {throw new HTTPException(status,{res:Response.json(error(code,message),{status})});};
const missing = item => stop(404,'missing',item+' does not exist. Refresh the list.');
const validate = (schema,input) => {
  const result=schema.safeParse(input);
  if (!result.success) {
    const path=result.error.issues[0]?.path.join('.');
    stop(400,'input','Check '+(path || 'the request')+' against GET /v1/schema.');
  }
  return result.data;
};
async function json(c,schema=inputs[c.req.method+' '+routePath(c)]) {
  if(c.req.header('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') stop(415,'type','Send application/json.');
  const data=await c.req.json().catch(()=>stop(400,'json','Send valid JSON.'));
  c.get('checkAccess')();
  return validate(schema,data);
}
const requireScope=(c,...needs)=>{
  const actor=c.get('actor');
  if(actor.id!=='owner' && !needs.every(s=>actor.scopes.includes(s))) stop(403,'scope','This token needs '+needs.join(' and ')+'.');
  return actor.id;
};
function binary(c,bytes,type) {
  c.header('Content-Type',type);
  c.header('Content-Disposition','attachment');
  return c.body(bytes);
}
export function studioService({database=':memory:',origin,port=5278,render}) {
  const db=new DatabaseSync(database);
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS apiKeys(id TEXT PRIMARY KEY,digest TEXT UNIQUE,name TEXT,scopes TEXT,expires INTEGER);
    CREATE TABLE IF NOT EXISTS events(ts INTEGER,actor TEXT,method TEXT,route TEXT,status INTEGER);
    CREATE TABLE IF NOT EXISTS backgrounds(projectId TEXT,sceneId TEXT,assetId TEXT,embedded TEXT,PRIMARY KEY(projectId,sceneId));
    CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,title TEXT,revision INTEGER,format TEXT,content TEXT);
    CREATE TABLE IF NOT EXISTS projectExpiry(projectId TEXT PRIMARY KEY,expiresAt INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,type TEXT,bytes INTEGER,content BLOB,basis TEXT,attestedAt INTEGER);
    CREATE TABLE IF NOT EXISTS uploaders(assetId TEXT PRIMARY KEY,actor TEXT);
  `);
  const query=(sql,...params)=>db.prepare(sql).get(...params);
  const all=(sql,...params)=>db.prepare(sql).all(...params);
  const run=(sql,...params)=>db.prepare(sql).run(...params);
  const listing=(c,select,where,...args)=>{
    const {limit,offset}=validate(page,c.req.query());
    const {total}=query('SELECT COUNT(*) AS total FROM '+where,...args);
    const items=all('SELECT '+select+' FROM '+where+' ORDER BY rowid DESC LIMIT ? OFFSET ?',...args,limit,offset);
    return {items,total,offset,limit};
  };
  const ownerToken=token();
  const ownerHash=hash(ownerToken);
  const app=new Hono();
  app.onError((err,c)=>err instanceof HTTPException?err.getResponse():c.json(error('internal','The local service failed. Check available storage and restart it.'),500));
  app.notFound(c=>c.json(error('route','Check the API address and method.'),404));
  app.use('*',async(c,next)=>{
    const host=c.req.header('host')??new URL(c.req.url).host;
    if(host!=='127.0.0.1:'+port || (c.req.header('origin')!==undefined && c.req.header('origin')!==origin)) stop(403,'origin','Use the Studio address set at startup.');
    c.header('Cache-Control','no-store');
    c.header('X-Content-Type-Options','nosniff');
    c.header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
    if(c.req.method==='OPTIONS' && c.req.header('origin')===origin && c.req.header('access-control-request-private-network')==='true')
      c.header('Access-Control-Allow-Private-Network','true');
    await next();
  });
  app.use('*',cors({origin,allowHeaders:['Authorization','Content-Type','Idempotency-Key'],allowMethods:['GET','PUT','POST','PATCH','DELETE']}));
  app.use('*',async(c,next)=>{
    await next();
    // Never log path parameters, bodies, query strings, headers, model text or raw failures.
    run('INSERT INTO events VALUES (?,?,?,?,?)',Date.now(),c.get('actor')?.id??'anonymous',c.req.method,routePath(c,-1)||'unknown',c.res.status);
    run('DELETE FROM events WHERE rowid <= (SELECT MAX(rowid) FROM events)-500');
  });
  const deny={message:error('auth','Use a current bearer token from Studio.')};
  app.use('*',bearerAuth({
    noAuthenticationHeader:deny,invalidAuthenticationHeader:deny,invalidToken:deny,
    verifyToken:(raw,c)=>{
      const digest=hash(raw);
      const row=digest===ownerHash ? {id:'owner',scopes:JSON.stringify(scopes)}
        : query('SELECT id,scopes FROM apiKeys WHERE digest=? AND expires>?',digest,Date.now());
      if(!row) return false;
      c.set('actor',{id:row.id,scopes:JSON.parse(row.scopes)});
      // An upload may finish after a scoped key has been withdrawn.
      c.set('checkAccess',()=>{
        if(row.id!=='owner'&&!query('SELECT 1 FROM apiKeys WHERE id=? AND expires>?',row.id,Date.now()))
          stop(401,'auth','This key is no longer active. Ask for a new key in Studio.');
      });
      return true;
    },
  }));
  const limit=maxSize=>bodyLimit({maxSize,onError:c=>c.json(error('size','Reduce the file to under '+maxSize/1048576+' MB.'),413)});
  const small=limit(1024**2), media=limit(100*1024**2);
  app.get('/v1/session',c=>c.json(c.get('actor')));
  app.get('/v1/schema',c=>c.json(apiSchema()));
  app.get('/v1/logs',c=>{requireScope(c,'owner');return c.json(listing(c,'*','events'));});
  app.get('/v1/keys',c=>{
    requireScope(c,'owner');
    const result=listing(c,'id,name,scopes,expires','apiKeys');
    return c.json({...result,items:result.items.map(k=>({...k,scopes:JSON.parse(k.scopes)}))});
  });
  app.post('/v1/keys',small,async c=>{
    requireScope(c,'owner');
    const {name,scopes,days}=await json(c);
    const secret=token(),id=randomUUID(),expires=Date.now()+days*86400000;
    run('INSERT INTO apiKeys VALUES (?,?,?,?,?)',id,hash(secret),name,JSON.stringify(scopes),expires);
    return c.json({id,name,scopes,expires,token:secret},201);
  });
  app.delete('/v1/keys/:id',c=>{
    requireScope(c,'owner');
    const id=c.req.param('id');
    if(!run('DELETE FROM apiKeys WHERE id=?',id).changes)missing('Token');
    jobs.revoke(id);
    return c.body(null,204);
  });

  app.get('/v1/assets',c=>{
    requireScope(c,'assets:read');
    return c.json(listing(c,'id,type,bytes,basis,attestedAt','assets'));
  });
  app.get('/v1/assets/:id/file',c=>{
    const actor=requireScope(c,'assets:read');
    const item=query('SELECT * FROM assets WHERE id=?',c.req.param('id'));
    if(!item)missing('File');
    if(actor!=='owner' && !item.attestedAt && !query('SELECT 1 FROM uploaders WHERE assetId=? AND actor=?',item.id,actor))
      stop(403,'consent','Ask the owner to approve this file before downloading.');
    return binary(c,item.content,item.type);
  });
  app.post('/v1/assets',media,async c=>{
    requireScope(c,'assets:write');
    const type=c.req.header('content-type')?.split(';')[0].trim().toLowerCase()??'';
    const bytes=Buffer.from(await c.req.arrayBuffer());
    c.get('checkAccess')();
    const kind=type.split('/')[0];
    if(!['audio','image','video'].includes(kind) || identify(bytes,kind)?.mime!==type)stop(415,'media','Send a supported picture, audio file or video with its correct media type.');
    const id=randomUUID();
    run('INSERT INTO assets VALUES (?,?,?,?,NULL,NULL)',id,type,bytes.length,bytes);
    run('INSERT INTO uploaders VALUES (?,?)',id,c.get('actor').id);
    return c.json({id,type,bytes:bytes.length},201);
  });
  app.put('/v1/assets/:id/consent',small,async c=>{
    requireScope(c,'owner');
    const {basis}=await json(c), attestedAt=Date.now(), id=c.req.param('id');
    if(!run('UPDATE assets SET basis=?,attestedAt=? WHERE id=?',basis,attestedAt,id).changes)missing('File');
    return c.json({id,basis,attestedAt});
  });
  for(const suffix of ['', '/consent'])app.delete('/v1/assets/:id'+suffix,c=>{
    requireScope(c,suffix?'owner':'assets:write');
    const id=c.req.param('id');
    if(!run((suffix?'UPDATE assets SET basis=NULL,attestedAt=NULL':'DELETE FROM assets')+' WHERE id=?',id).changes)missing('File');
    run('DELETE FROM uploaders WHERE assetId=?',id);
    jobs.withdraw(id);
    for(const row of all('SELECT projectId FROM backgrounds WHERE assetId=?',id))jobs.removeProject(row.projectId);
    return c.body(null,204);
  });

  const checkMedia=id=>{
    if(query('SELECT 1 FROM projectExpiry WHERE projectId=? AND expiresAt<=?',id,Date.now()))
      stop(409,'consent','Media permission expired. Review it in Studio and send a new copy.');
    const invalid=query('SELECT 1 FROM backgrounds b LEFT JOIN assets a ON b.assetId=a.id WHERE b.projectId=? AND a.attestedAt IS NULL',id);
    if(invalid)stop(409,'consent','Replace the withdrawn background or renew permission first.');
  };
  app.get('/v1/projects',c=>{
    requireScope(c,'projects:read');
    return c.json(listing(c,'id,title,revision,format,(SELECT expiresAt FROM projectExpiry WHERE projectId=projects.id) AS expiresAt','projects'));
  });
  app.post('/v1/projects',media,async c=>{
    // Only the paired owner can supply a snapshot with face and voice permissions.
    requireScope(c,'owner');
    const data=await json(c);
    const project=data.backup.project,id=randomUUID();
    delete project.notes;
    const format=data.render?.plan.format??null;
    if(data.expiresAt && data.expiresAt<=Date.now())stop(409,'consent','Review expired media permissions in Studio first.');
    db.exec('BEGIN');
    try {
      if(data.expiresAt)run('INSERT INTO projectExpiry VALUES (?,?)',id,data.expiresAt);
      run('INSERT INTO projects VALUES (?,?,1,?,?)',id,project.title,format,JSON.stringify(data));
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    return c.json({id,title:project.title,revision:1,format},201);
  });
  app.get('/v1/projects/:id',c=>{
    requireScope(c,'projects:read');
    const item=query('SELECT * FROM projects WHERE id=?',c.req.param('id'));
    if(!item)missing('Project');
    const {content,...meta}=item;
    const {scenes,aspect}=JSON.parse(content).backup.project;
    return c.json({...meta,aspect,scenes:scenes.map(({id,script,background,elements})=>({id,script,background,elements:elements.filter(e=>e?.type==='text').map(({type,text})=>({type,text}))}))});
  });
  app.get('/v1/projects/:id/file',c=>{
    requireScope(c,'projects:read','assets:read');
    checkMedia(c.req.param('id'));
    const item=query('SELECT content FROM projects WHERE id=?',c.req.param('id'));
    if(!item)missing('Project');
    return c.json(JSON.parse(item.content).backup);
  });
  app.delete('/v1/projects/:id',c=>{
    requireScope(c,'projects:write');
    const expected=validate(revision,c.req.query('revision'));
    const id=c.req.param('id');
    if(!run('DELETE FROM projects WHERE id=? AND revision=?',id,expected).changes)stop(409,'revision','Refresh the project before deleting.');
    run('DELETE FROM backgrounds WHERE projectId=?',id);
    jobs.removeProject(id);
    run('DELETE FROM projectExpiry WHERE projectId=?',id);
    return c.body(null,204);
  });
  app.patch('/v1/projects/:id/scenes/:scene',small,async c=>{
    requireScope(c,'projects:write');
    const {script,color,imageAssetId,revision}=await json(c);
    const id=c.req.param('id');
    const item=query('SELECT * FROM projects WHERE id=?',id);
    if(!item)missing('Project');
    if(item.revision!==revision)stop(409,'revision','Fetch the latest revision before editing.');
    const data=JSON.parse(item.content);
    const scene=data.backup.project.scenes.find(s=>s.id===c.req.param('scene'));
    if(!scene)missing('Scene');
    if(script!==undefined && script!==scene.script){
      if(scene.elements.some(layer=>layer?.cue)) stop(409,'timing','Adjust word anchors in Studio before replacing this script.');
      scene.script=script; scene.take=null; scene.audioAssetId=null;
      delete data.render; // A new take and font/timing measurements must precede another render.
    }
    if(color||imageAssetId){
      const prior=query('SELECT embedded FROM backgrounds WHERE projectId=? AND sceneId=?',id,scene.id);
      if(prior)data.backup.assets=data.backup.assets.filter(a=>a.id!==prior.embedded);
    }
    if(color)scene.background={kind:'color',color};
    if(imageAssetId){
      requireScope(c,'assets:read');
      const asset=query("SELECT * FROM assets WHERE id=? AND type LIKE 'image/%'",imageAssetId);
      if(!asset?.attestedAt) stop(409,'consent','Choose an image whose use was confirmed by the owner.');
      const assetId=randomUUID();
      data.backup.assets.push({id:assetId,kind:'image',name:'Background',type:asset.type,data:Buffer.from(asset.content).toString('base64')});
      scene.background={kind:'image',assetId};
    }
    const format=data.render?.plan.format??null;
    const content=JSON.stringify(data);
    if(Buffer.byteLength(content)>100*1024**2)stop(413,'size','Remove unused media in Studio before adding another image.');
    db.exec('BEGIN');
    try{
      if(color)run('DELETE FROM backgrounds WHERE projectId=? AND sceneId=?',id,scene.id);
      if(imageAssetId)run('INSERT OR REPLACE INTO backgrounds VALUES (?,?,?,?)',id,scene.id,imageAssetId,scene.background.assetId);
      run('UPDATE projects SET revision=revision+1,format=?,content=? WHERE id=?',format,content,id);
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    return c.json({id,revision:revision+1,format});
  });
  const jobs=installJobs({app,db,run,query,all,requireScope,listing,stop,missing,json,binary,small,media,hash,render,checkMedia});
  return {app,ownerToken,async close(){await jobs.close();db.close();}};
}
