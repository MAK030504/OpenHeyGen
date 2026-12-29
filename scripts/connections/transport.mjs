import { createHash, randomBytes, randomUUID } from 'node:crypto';
import sdk from 'dropbox';
import { Problem, check, LIMIT } from './queue.mjs';

export const callback = 'http://localhost:5279/dropbox/callback';
const scope = 'files.content.write';
const API = 'http://127.0.0.1:5278/v1';

// Credentials stay with this user-owned process. Bind rules to one grant, never a later account.
export function connector(db, {clientId,receiver,apiToken,send=fetch}) {
  const target = receiver ? new URL(receiver) : null;
  check(!target || (target.protocol === 'https:' && !target.hash && !target.username && !target.password),
    'Use an HTTPS receiver without a username, password or fragment.');
  const receiverId = target ? createHash('sha256').update(target.href).digest('hex') : null;
  const request = (url, init) => send(url, {...init, redirect:'error',credentials:'omit',
    signal:init?.signal ?? AbortSignal.timeout(30000)});
  db.exec('CREATE TABLE IF NOT EXISTS grant_store (id INTEGER PRIMARY KEY, client TEXT, binding TEXT, refresh TEXT)');
  let pending, grant = db.prepare('SELECT * FROM grant_store WHERE id=1').get();
  const materialize = () => grant && new sdk.Dropbox({clientId:grant.client, refreshToken:grant.refresh, fetch:request});
  let client = materialize();
  const available = () => ({webhook:receiverId,dropbox:grant?.binding,render:Boolean(apiToken)});
  function settings() {
    return {receiver:target?.origin, render:Boolean(apiToken), oauth:Boolean(clientId),
      connected:Boolean(grant), scope, callback};
  }
  async function authorize() {
    check(clientId && /^[\w-]+$/.test(clientId), 'Set the Dropbox app key for the delivery service.');
    check(!grant,'Disconnect the current account before choosing another.');
    const state = randomBytes(32).toString('base64url');
    const auth = new sdk.DropboxAuth({clientId,fetch:request});
    const url = await auth.getAuthenticationUrl(callback,state,'code','offline',[scope],'none',true);
    pending = {state,auth,expires:Date.now()+600000};
    return {url};
  }
  async function accept(params) {
    check(pending && !pending.busy && pending.expires > Date.now() && pending.state === params.get('state'),
      'This request expired. Start again in Integrations.');
    const ticket = pending;
    ticket.busy = true;
    const code = params.get('code');
    check(code && !params.has('error'), 'Dropbox permission was declined. You can close this window.');
    const {result} = await ticket.auth.getAccessTokenFromCode(callback,encodeURIComponent(code));
    check(result?.refresh_token && result.scope?.split(' ').includes(scope), 'Allow file uploads and reconnect.');
    check(ticket === pending && !grant, 'Start a new connection in Integrations.');
    const binding = randomUUID();
    db.prepare('INSERT INTO grant_store VALUES (1,?,?,?)').run(clientId,binding,result.refresh_token);
    grant = {client:clientId,binding,refresh:result.refresh_token};
    client = materialize();
    pending = null;
  }
  async function revoke() {
    const previous = client;
    pending = grant = client = null;
    db.exec('DELETE FROM grant_store');
    try { await previous?.authTokenRevoke(); }
    catch { throw new Problem('Disconnected here. Remove this app under Connected apps in Dropbox to confirm revocation.',502); }
  }
  async function api(path, signal, options={}) {
    check(apiToken, 'Set a developer token with permission to run and read jobs.');
    const response = await request(API+path, {...options,signal,
      headers:{...options.headers,authorization:'Bearer '+apiToken}});
    if (!response.ok) {
      await response.body?.cancel();
      throw new Problem('The renderer returned HTTP ' + response.status + '. Check job permissions and project revision.',response.status);
    }
    return response;
  }
  function job(id) {
    check(typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id),'The renderer returned an invalid job.');
    return '/jobs/'+id;
  }
  return {
    available,settings,authorize,accept,revoke,
    async upload(path,data,signal) {
      check(client,'Connect Dropbox first.');
      try {
        const result = await client.filesUpload({path,contents:Buffer.from(data.buffer,data.byteOffset,data.byteLength),
          mode:{'.tag':'overwrite'},autorename:false,mute:true},{signal});
        check(result?.result?.size === data.byteLength, 'The file size was not confirmed. Check Dropbox.',502);
      } catch (error) {
        if ([400,401,403].includes(error.status)) throw new Problem('Dropbox refused the upload. Check permissions and reconnect.',403);
        throw error;
      }
    },
    async post(body,headers,signal) {
      const response = await request(target,{method:'POST',body,headers,signal});
      await response.body?.cancel();
      check(response.ok,'Receiver returned HTTP '+response.status+'. Check the receiving service.',response.status);
    },
    async render(rule,key,signal) {
      const response = await api('/projects/'+rule.project+'/render',signal,{method:'POST',
        headers:{'content-type':'application/json','Idempotency-Key':key},
        body:JSON.stringify({revision:rule.revision,format:rule.format})});
      const {id} = await response.json();
      job(id);
      return id;
    },
    async status(id,signal) { return (await api(job(id),signal)).json(); },
    async result(id,signal) {
      const response = await api(job(id)+'/result',signal);
      check(response.body && Number(response.headers.get('content-length')) <= LIMIT,'Use a video up to 100 MB.');
      const chunks = [];
      let length = 0;
      for await (const chunk of response.body) {
        length += chunk.length;
        check(length <= LIMIT, 'Use a video up to 100 MB.');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks,length);
    },
    async stop(id) {
      const response = await api(job(id),undefined,{method:'DELETE'});
      await response.body?.cancel();
    },
  };
}
