import {randomUUID} from 'node:crypto';
import {activity,catalog,page,results,stages} from './contracts.mjs';
import {identify} from '../../apps/runner/src/media.mjs';

const columns='id,kind,status,progress,error,projectId,revision,created';
export function installJobs({app,db,run,query,all,requireScope,listing,stop,missing,json,binary,small,media,hash,render,checkMedia}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs(
      id TEXT PRIMARY KEY,actor TEXT,kind TEXT,status TEXT,progress REAL,error TEXT,created INTEGER,
      projectId TEXT,revision INTEGER,assetId TEXT,request TEXT,type TEXT,result BLOB
    );
    CREATE TABLE IF NOT EXISTS submissions(actor TEXT,key TEXT,digest TEXT,ids TEXT,PRIMARY KEY(actor,key));
    CREATE TABLE IF NOT EXISTS jobAssets(jobId TEXT,assetId TEXT,PRIMARY KEY(jobId,assetId));
    INSERT OR IGNORE INTO jobAssets SELECT id,assetId FROM jobs WHERE assetId IS NOT NULL;
    UPDATE jobs SET status='failed', error='The service restarted. Check any charge before submitting again.'
      WHERE status='running' OR status='queued' AND kind='render';
  `);
  let catalogAt=0, models=[];
  const claims=new Map();
  const info=id=>query('SELECT '+columns+' FROM jobs WHERE id=?',id);
  const requireJob=(c,scope='jobs:read')=>{
    const actor=requireScope(c,scope);
    const job=info(c.req.param('id'));
    if(!job || (actor!=='owner' && query('SELECT actor FROM jobs WHERE id=?',job.id).actor!==actor))missing('Job');
    return job;
  };
  const conflict=message=>stop(409,'state',message);
  const active="status IN ('queued','running')";
  const update=(id,fraction)=>run("UPDATE jobs SET progress=MAX(progress,?) WHERE id=? AND status='running'",fraction,id);
  const finish=(id,type,result)=>run("UPDATE jobs SET type=?,result=?,progress=1,status='done' WHERE id=? AND status='running'",type,result,id);
  const fail=(id,message)=>run("UPDATE jobs SET status='failed',error=? WHERE id=? AND status='running'",message,id);
  let executing,closing=false;
  let serial=Promise.resolve();
  const cancel=id=>{
    run("UPDATE jobs SET status='cancelled' WHERE id=? AND "+active,id);
    claims.delete(id);
    if(executing?.id===id)executing.control.abort();
  };
  const cancelMatching=(column,value)=>{
    for(const {id} of all('SELECT id FROM jobs WHERE '+column+'=? AND '+active,value))cancel(id);
  };
  function expire(){
    const now=Date.now();
    const stale=all(`SELECT id FROM jobs WHERE ${active} AND (
      actor!='owner' AND NOT EXISTS (SELECT 1 FROM apiKeys WHERE apiKeys.id=jobs.actor AND expires>?)
      OR EXISTS (SELECT 1 FROM projectExpiry WHERE projectId=jobs.projectId AND expiresAt<=?)
    )`,now,now);
    for(const {id} of stale)cancel(id);
    for(const [id,lastSeen] of claims)if(now-lastSeen>120000){
      fail(id,'Studio lost contact. Check any charge before submitting again.');
      claims.delete(id);
    }
  }
  const cleanup=setInterval(expire,10000);
  cleanup.unref();
  const checkJobMedia=id=>{
    if(query('SELECT 1 FROM jobs j LEFT JOIN projects p ON p.id=j.projectId WHERE j.id=? AND j.projectId IS NOT NULL AND p.id IS NULL',id))
      conflict('This project copy has been removed. Ask the owner to send a new one.');
    if(query(`SELECT 1 FROM jobAssets j LEFT JOIN assets a ON a.id=j.assetId
      WHERE j.jobId=? AND a.attestedAt IS NULL`,id))
      conflict('Permission for a source file has been withdrawn.');
    if(query('SELECT 1 FROM projectExpiry e JOIN jobs j ON j.projectId=e.projectId WHERE j.id=? AND e.expiresAt<=?',id,Date.now()))
      conflict('Permission for media in this export expired.');
  };
  function enqueue(id){
    // Avoid multiple browser encoders competing for the same hardware.
    serial=serial.then(async()=>{
      expire();
      const job=info(id);
      if(!job || job.status!=='queued' || closing)return;
      const project=query('SELECT content,format FROM projects WHERE id=? AND revision=?',job.projectId,job.revision);
      run("UPDATE jobs SET status='running' WHERE id=?",id);
      if(!project)return fail(id,'Project changed. Submit the current revision.');
      const control=new AbortController();
      executing={id,control};
      try {
        const result=await render({content:project.content,format:project.format,signal:control.signal,progress:n=>update(id,n/100)});
        expire();
        control.signal.throwIfAborted();
        finish(id,'video/'+project.format,result);
      } catch { fail(id,'The renderer could not export this copy. Check Chrome, the Studio build and your prepared render file.'); }
      finally { executing=undefined; }
    }).catch(()=>fail(id,'Check local storage and restart the service.'));
  }
  const sources=r=>r.kind==='talking-photo'?[[r.photoId,'image'],[r.audioId,'audio']]:r.assetId?[[r.assetId,'video']]:[];
  const authorizedAssets=request=>{
    for(const [id,kind] of sources(request)){
      const asset=query('SELECT type,attestedAt FROM assets WHERE id=?',id);
      if(!asset?.attestedAt || !asset.type.startsWith(kind+'/'))conflict('Choose an approved '+kind+' file.');
    }
  };
  const newJobs=(c,requests,batch=false)=>{
    const actor=c.get('actor').id;
    const key=c.req.header('idempotency-key');
    if(!/^[\w.-]{8,100}$/.test(key??''))stop(400,'key','Use a unique Idempotency-Key header, 8 to 100 letters, numbers, dots, hyphens or underscores.');
    const digest=hash(JSON.stringify([batch,requests]));
    const existing=query('SELECT * FROM submissions WHERE actor=? AND key=?',actor,key);
    const answer=(ids,status)=>c.json(batch?{items:ids.map(info)}:info(ids[0]),status);
    if(existing){
      if(existing.digest!==digest)conflict('That submission key was already used with different input.');
      return answer(JSON.parse(existing.ids),200);
    }
    expire();
    if(query('SELECT COUNT(*) AS count FROM jobs WHERE '+active).count+requests.length>100)stop(429,'busy','Wait for jobs to finish or cancel pending requests.');
    for(const r of requests) {
      if(r.kind==='render') {
        checkMedia(r.projectId);
        const p=query('SELECT revision,format FROM projects WHERE id=?',r.projectId);
        if(!p)missing('Project');
        if(p.revision!==r.revision)conflict('Refresh the project revision.');
        if(!p.format || p.format!==r.format)conflict('Use the prepared format or send a new render copy from Studio.');
      }
      if(sources(r).length){requireScope(c,'assets:read');authorizedAssets(r);}
      if(r.model && catalogAt && !models.some(entry=>entry.id===r.model && entry.stage===stages[r.kind] && entry.selected))
        conflict('Choose a selected source for this operation. Ask the owner to update the source list if needed.');
      if(r.kind==='clip' && r.start>=r.end)stop(400,'range','Choose an end after the start.');
      if(r.previous) {
        requireScope(c,'jobs:read');
        const prior=query("SELECT actor FROM jobs WHERE id=? AND kind='agent' AND status='done'",r.previous);
        if(!prior || actor!==prior.actor)conflict('Use a completed agent turn from this token.');
      }
    }
    const ids=requests.map(()=>randomUUID());
    db.exec('BEGIN');
    try {
      requests.forEach((r,i)=>run(`INSERT INTO jobs(id,actor,kind,status,progress,created,projectId,revision,assetId,request)
        VALUES (?,?,?,'queued',0,?,?,?,?,?)`,ids[i],actor,r.kind,Date.now(),r.projectId??null,r.revision??null,r.assetId??null,JSON.stringify(r)));
      requests.forEach((r,i)=>{
        for(const [asset] of sources(r))run('INSERT INTO jobAssets VALUES (?,?)',ids[i],asset);
        if(r.kind==='render')run('INSERT OR IGNORE INTO jobAssets SELECT ?,assetId FROM backgrounds WHERE projectId=?',ids[i],r.projectId);
      });
      run('INSERT INTO submissions VALUES (?,?,?,?)',actor,key,digest,JSON.stringify(ids));
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    if(requests[0].kind==='render')enqueue(ids[0]);
    return answer(ids,202);
  };
  app.post('/v1/projects/:id/render',small,async c=>{
    requireScope(c,'jobs:run');
    return newJobs(c,[{kind:'render',projectId:c.req.param('id'),...await json(c)}]);
  });
  app.get('/v1/jobs',c=>{
    const actor=requireScope(c,'jobs:read');
    return c.json(actor==='owner'?listing(c,columns,'jobs'):listing(c,columns,'jobs WHERE actor=?',actor));
  });
  app.get('/v1/jobs/:id',c=>c.json(requireJob(c)));
  app.delete('/v1/jobs/:id',c=>{
    const job=requireJob(c,'jobs:read');
    requireScope(c,job.kind==='render'?'jobs:run':'models:run');
    cancel(job.id); return c.json(info(job.id));
  });
  app.get('/v1/jobs/:id/result',c=>{
    const job=requireJob(c);
    if(job.status!=='done')conflict('Wait for the job to finish.');
    checkJobMedia(job.id);
    const {result,type}=query('SELECT result,type FROM jobs WHERE id=?',job.id);
    return binary(c,result,type);
  });

  app.get('/v1/models',c=>{
    requireScope(c,'models:read');
    const parsed=page.safeParse(c.req.query());
    if(!parsed.success)stop(400,'input','Choose a page size from 1 to 100 and a non-negative offset.');
    const {limit,offset}=parsed.data;
    return c.json({items:models.slice(offset,offset+limit),total:models.length,offset,limit,publishedAt:catalogAt||null});
  });
  app.put('/v1/models',small,async c=>{
    requireScope(c,'owner');
    models=await json(c,catalog);catalogAt=Date.now();
    return c.body(null,204);
  });
  app.post('/v1/operations',small,async c=>{
    requireScope(c,'models:run','jobs:read');
    return newJobs(c,[await json(c)]);
  });
  app.post('/v1/bulk',small,async c=>{
    requireScope(c,'models:run','jobs:read');
    return newJobs(c,(await json(c)).operations,true);
  });
  app.get('/v1/agents/:id',c=>{
    const job=requireJob(c);
    if(job.kind!=='agent')missing('Agent session');
    const turns=[];
    let previous=job.id;
    while(previous && turns.length<16){
      const row=query('SELECT id,status,request,result FROM jobs WHERE id=?',previous);
      if(!row)break;
      const data=JSON.parse(row.request);
      turns.unshift({id:row.id,status:row.status,instruction:data.instruction,...(row.result&&{scenes:JSON.parse(Buffer.from(row.result).toString()).scenes})});
      previous=data.previous;
    }
    return c.json({turns,earlier:previous??null});
  });
  // Only Studio's owner may review the request, start the selected adapter and return its actual result.
  app.get('/v1/review',c=>{
    requireScope(c,'owner');
    const result=listing(c,columns+',request',"jobs WHERE kind!='render' AND "+active);
    return c.json({...result,items:result.items.map(job=>{
      const {actor}=query('SELECT actor FROM jobs WHERE id=?',job.id);
      const requester=actor==='owner'?'Owner':query('SELECT name FROM apiKeys WHERE id=?',actor)?.name;
      return {...job,requester,request:JSON.parse(job.request)};
    })});
  });
  app.post('/v1/review/:id/claim',c=>{
    const job=requireJob(c,'owner');
    if(job.kind==='render'||job.status!=='queued')conflict('This request is no longer pending.');
    const row=query('SELECT actor,request FROM jobs WHERE id=?',job.id);
    if(row.actor!=='owner' && !query('SELECT 1 FROM apiKeys WHERE id=? AND expires>?',row.actor,Date.now())){
      cancel(job.id);
      conflict('This request has expired.');
    }
    const input=JSON.parse(row.request);
    authorizedAssets(input);
    run("UPDATE jobs SET status='running' WHERE id=?",job.id);
    claims.set(job.id,Date.now());
    return c.json(info(job.id));
  });
  app.patch('/v1/review/:id',small,async c=>{
    const job=requireJob(c,'owner');
    if(job.kind==='render'||job.status!=='running')conflict('This request is no longer running.');
    const {fraction,failed}=await json(c,activity);
    expire();
    if(info(job.id).status!=='running')return c.json(info(job.id));
    if(failed){
      claims.delete(job.id);
      fail(job.id,'Studio could not complete the request. Review the source and any charges before retrying.');
    }else{
      claims.set(job.id,Date.now());
      if(fraction!==undefined)update(job.id,fraction);
    }
    return c.json(info(job.id));
  });
  app.put('/v1/review/:id/result',media,async c=>{
    const job=requireJob(c,'owner');
    const type=c.req.header('content-type')?.split(';')[0];
    if(job.kind==='render'||job.status!=='running')conflict('This request is no longer running.');
    const bytes=Buffer.from(await c.req.arrayBuffer());
    expire();
    checkJobMedia(job.id);
    const expected={speech:'audio',image:'image',clip:'video',dub:'video','talking-photo':'video'}[job.kind];
    if(expected){
      if(!type || identify(bytes,expected)?.mime!==type)stop(415,'media','Check the result media type.');
    }else{
      if(type!=='application/json')stop(415,'type','Send a JSON result.');
      let data;
      try {data=JSON.parse(bytes.toString());}catch{stop(400,'json','Check the result JSON.');}
      if(!results[job.kind]?.safeParse(data).success)stop(400,'result','Check the result against the operation schema.');
      if(job.kind==='translate' && data.texts.length!==JSON.parse(query('SELECT request FROM jobs WHERE id=?',job.id).request).texts.length)
        stop(400,'result','Return one translation per input.');
    }
    if(!finish(job.id,type,bytes).changes)conflict('The job was cancelled during transfer.');
    claims.delete(job.id);
    return c.json(info(job.id));
  });
  return {
    revoke:id=>cancelMatching('actor',id),
    withdraw:id=>{
      for(const row of all('SELECT jobId FROM jobAssets WHERE assetId=?',id))cancel(row.jobId);
    },
    removeProject:id=>cancelMatching('projectId',id),
    async close(){closing=true;clearInterval(cleanup);executing?.control.abort();await serial;},
  };
}
