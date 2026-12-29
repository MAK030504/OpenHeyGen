// One worker owns the queue. The id of a run survives restarts and all delivery attempts.
import { randomBytes, randomUUID } from 'node:crypto';
import { Cron } from 'croner';
import { Webhook } from 'standardwebhooks';

export const LIMIT = 100 * 1024 * 1024;
const secret = () => 'whsec_' + randomBytes(32).toString('base64');
export class Problem extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function check(condition, message, status) {
  if (!condition) throw new Problem(message, status);
}
export function sign(secret, id, payload, time = new Date()) {
  return {
    'content-type':'application/json', 'webhook-id':id,
    'webhook-timestamp':String(Math.floor(time.getTime()/1000)),
    'webhook-signature':new Webhook(secret).sign(id, time, payload),
  };
}
function nextOccurrence(rule, now) {
  if (rule.trigger !== 'daily' && rule.trigger !== 'weekly') return null;
  const at = new Date(rule.first);
  const day = rule.trigger === 'weekly' ? at.getUTCDay() : '*';
  const pattern = `${at.getUTCMinutes()} ${at.getUTCHours()} * * ${day}`;
  return new Cron(pattern, {timezone:'UTC'}).nextRun(new Date(now)).getTime();
}
export function plan(input, available, now = Date.now()) {
  check(input && input.approved === true, 'Review who will receive this delivery.');
  const {trigger, destination, source, format} = input;
  check(['now','once','daily','weekly','incoming'].includes(trigger), 'Choose when to deliver.');
  check(['webhook','dropbox'].includes(destination) && available[destination], 'Connect the destination first.');
  const first = trigger === 'now' ? now : trigger === 'incoming' ? null : input.first;
  check(trigger === 'incoming' || Number.isSafeInteger(first) && first >= now && first < 8640000000000000, 'Choose a future date.');
  check(format === 'webm' || format === 'mp4', 'Choose WebM or MP4.');
  const rule = {trigger, destination, first, source, format, binding:available[destination]};
  if (source === 'render') {
    check(available.render, 'Set up the local project service first.');
    check(typeof input.project === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(input.project)
      && Number.isSafeInteger(input.revision) && input.revision > 0, 'Choose an API project ID and a saved revision.');
    return {...rule, project:input.project, revision:input.revision};
  }
  check(source === 'export' && typeof input.id === 'string' && /^[\w-]{1,100}$/.test(input.id)
    && typeof input.title === 'string' && input.title.length <= 256 && Number.isFinite(input.durationSec)
    && input.durationSec > 0 && Number.isSafeInteger(input.createdAt), 'Choose a finished export.');
  return {...rule, id:input.id, title:input.title, durationSec:input.durationSec, createdAt:input.createdAt};
}
function bodyFor(rule, job) {
  const video = rule.source === 'export'
    ? {id:rule.id, title:rule.title, durationSec:rule.durationSec, createdAt:rule.createdAt}
    : {id:job.external, project:rule.project, revision:rule.revision};
  return JSON.stringify({event:'video.ready', ...video, mimeType:'video/' + rule.format});
}
export function queue(db, transport) {
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS rules (
      id TEXT PRIMARY KEY, config TEXT NOT NULL, due INTEGER, incoming TEXT, outgoing TEXT, enabled INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS files (
      rule TEXT PRIMARY KEY REFERENCES rules(id) ON DELETE CASCADE, video BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, rule TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
      event TEXT NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL, due INTEGER NOT NULL,
      external TEXT, attempts INTEGER DEFAULT 0, failures INTEGER DEFAULT 0,
      progress REAL, detail TEXT DEFAULT '', UNIQUE(rule,event)
    );
    CREATE INDEX IF NOT EXISTS ready ON runs(state,due);
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY, run TEXT NOT NULL, at INTEGER NOT NULL, detail TEXT NOT NULL
    );
  `);
  const active = new Map();
  const transaction = (work) => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  function log(run, detail) {
    db.prepare('INSERT INTO history (run,at,detail) VALUES (?,?,?)').run(run, Date.now(), detail);
    db.exec('DELETE FROM history WHERE id < (SELECT max(id)-499 FROM history)');
  }
  const count = () => db.prepare("SELECT count(*) n FROM runs WHERE state IN ('queued','rendering','sending')").get().n;
  function create(config, video) {
    const rule = plan(config, transport.available());
    const upload = rule.source === 'export' && rule.destination === 'dropbox';
    check(upload ? video?.length && video.length <= LIMIT : !video, 'Choose a video up to 100 MB.');
    check(db.prepare('SELECT count(*) n FROM rules').get().n < 100, 'Remove an unused rule first.');
    check((db.prepare('SELECT sum(length(video)) n FROM files').get().n ?? 0) + (video?.length ?? 0) <= LIMIT * 5,
      'Remove older deliveries to free local storage.');
    const id = randomUUID();
    const incoming = rule.trigger === 'incoming' ? secret() : null;
    const outgoing = rule.destination === 'webhook' ? secret() : null;
    transaction(() => {
      db.prepare('INSERT INTO rules VALUES (?,?,?,?,?,?)').run(id, JSON.stringify(rule), rule.first, incoming, outgoing, incoming || outgoing ? 0 : 1);
      if (upload) db.prepare('INSERT INTO files VALUES (?,?)').run(id, video);
      log(id, 'Saved delivery');
    });
    return {id, incoming, outgoing};
  }
  function enqueue(rule, event, now) {
    const prior = db.prepare('SELECT id FROM runs WHERE rule=? AND event=?').get(rule,event);
    if (prior) return {id:prior.id, duplicate:true};
    check(count() < 100, 'Queue is full. Retry later.', 429);
    const id = randomUUID();
    db.prepare("INSERT INTO runs (id,rule,event,created,state,due) VALUES (?,?,?,?,'queued',?)").run(id,rule,event,now,now);
    log(id, 'Queued');
    return {id, duplicate:false};
  }
  function enable(id) {
    check(db.prepare('UPDATE rules SET enabled=1 WHERE id=? AND enabled=0').run(id).changes, 'Check your saved rules.', 404);
    log(id,'Enabled delivery');
  }
  function incoming(id, payload, headers) {
    const row = db.prepare('SELECT incoming FROM rules WHERE id=? AND enabled=1').get(id);
    check(row?.incoming, 'Unknown trigger.', 404);
    const event = headers['webhook-id'];
    check(typeof event === 'string' && /^[\w.-]{1,128}$/.test(event), 'Invalid event ID.');
    let verified;
    try { verified = new Webhook(row.incoming).verify(payload, headers); }
    catch { throw new Problem('Check the signature, time and event body.', 401); }
    check(verified?.event === 'delivery.requested' && Object.keys(verified).length === 1,
      'Send only the delivery.requested event. This action has a fixed source and destination.');
    return transaction(() => enqueue(id, event, Date.now()));
  }
  function schedule(now) {
    transaction(() => {
      for (const row of db.prepare('SELECT * FROM rules WHERE enabled=1 AND due<=? ORDER BY due').all(now)) {
        if (count() >= 100) break;
        enqueue(row.id, 'timer.' + row.due, now);
        // Coalesce missed repeats. Never replay a whole backlog on wake.
        db.prepare('UPDATE rules SET due=? WHERE id=?').run(nextOccurrence(JSON.parse(row.config), now), row.id);
      }
    });
  }
  function move(id, state, detail, due, failures = 0) {
    db.prepare('UPDATE runs SET state=?, detail=?, due=?, failures=? WHERE id=?').run(state,detail,due,failures,id);
    if (detail && (state !== 'rendering' || detail.endsWith('Retrying.'))) log(id,detail);
  }
  async function tick(now = Date.now()) {
    if (active.size) return;
    schedule(now);
    const job = db.prepare(`SELECT runs.*, rules.config,rules.outgoing FROM runs JOIN rules ON rules.id=runs.rule
      WHERE runs.state IN ('queued','rendering','sending') AND runs.due<=? ORDER BY runs.due LIMIT 1`).get(now);
    if (!job) return;
    const rule = JSON.parse(job.config);
    const controller = new AbortController();
    active.set(job.id, controller);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
    try {
      check(transport.available()[rule.destination] === rule.binding, 'Destination changed. Remove this rule and review a new one.');
      if (rule.source === 'render' && !job.external) {
        const id = await transport.render(rule, job.id, signal);
        if (controller.signal.aborted) { await transport.stop(id); return; }
        db.prepare('UPDATE runs SET external=? WHERE id=?').run(id,job.id);
        return move(job.id, 'rendering', 'Waiting for the renderer', now + 2000);
      }
      if (job.state === 'rendering') {
        const result = await transport.status(job.external, signal);
        signal.throwIfAborted();
        if (['failed','cancelled'].includes(result.status)) {
          // A new render must get a new submission ID. Reusing this ID would return the terminal failure.
          return move(job.id,'stopped','Render stopped. Check the saved revision and create a new delivery.',now);
        }
        check(['queued','running','done'].includes(result.status), 'Check the renderer and try again.');
        db.prepare('UPDATE runs SET progress=? WHERE id=?').run(result.progress ?? null, job.id);
        if (result.status !== 'done') return move(job.id, 'rendering', 'Rendering', now + 2500);
      }
      db.prepare("UPDATE runs SET state='sending', attempts=attempts+1 WHERE id=?").run(job.id);
      log(job.id, 'Sending attempt ' + (job.attempts + 1));
      if (rule.destination === 'webhook') {
        const body = bodyFor(rule, job);
        await transport.post(body, sign(job.outgoing, job.id, body), signal);
      } else {
        const data = job.external ? await transport.result(job.external, signal)
          : db.prepare('SELECT video FROM files WHERE rule=?').get(job.rule)?.video;
        signal.throwIfAborted();
        check(data?.length && data.length <= LIMIT, 'Use a nonempty video up to 100 MB.');
        await transport.upload('/OpenHeyGen-' + job.id + '.' + rule.format, data, signal);
      }
      if (!controller.signal.aborted) move(job.id,'done','Delivered',now);
    } catch (error) {
      if (controller.signal.aborted) return;
      const delay = [5000,30000,120000,600000][job.failures];
      const retry = delay && (!(error instanceof Problem) || error.status >= 500 || [408,429].includes(error.status));
      const message = error instanceof Problem ? error.message : 'Delivery unconfirmed. Check the service and network.';
      const phase = db.prepare('SELECT state FROM runs WHERE id=?').get(job.id)?.state;
      if (phase) move(job.id,retry ? phase : 'failed',message + (retry ? ' Retrying.' : ''),now+(delay ?? 0),job.failures+1);
    } finally { active.delete(job.id); }
  }
  async function cancel(id) {
    const row = db.prepare('SELECT * FROM runs WHERE id=?').get(id);
    check(row && !['done','cancelled'].includes(row.state), 'This run has already ended.', 409);
    active.get(id)?.abort();
    move(id,'cancelled','Stopped locally. A delivery already sent cannot be recalled.',Date.now());
    if (row.external && row.state === 'rendering') await transport.stop(row.external);
  }
  function retry(id) {
    const row = db.prepare('SELECT * FROM runs WHERE id=?').get(id);
    check(row && ['failed','done'].includes(row.state), 'Wait for this run to end first.',409);
    move(id, row.external && !row.attempts ? 'rendering' : 'queued', 'Requested another delivery', Date.now());
  }
  function remove(id) {
    const jobs = db.prepare('SELECT * FROM runs WHERE rule=?').all(id);
    for (const job of jobs) active.get(job.id)?.abort();
    db.prepare('DELETE FROM rules WHERE id=?').run(id);
    log(id,'Removed rule and queued files');
    for (const job of jobs) if (job.external && job.state === 'rendering')
      void transport.stop(job.external).catch(() => log(job.id,'Check the renderer to confirm cancellation.'));
  }
  function disconnect() {
    for (const row of db.prepare('SELECT id,config FROM rules').all())
      if (JSON.parse(row.config).destination === 'dropbox') remove(row.id);
  }
  function list() {
    const rules = db.prepare('SELECT id,config,due,enabled FROM rules ORDER BY rowid DESC').all().map(({id,config,due,enabled}) => {
      const {binding, ...rule} = JSON.parse(config);
      return {id,rule,due,enabled,ready:binding === transport.available()[rule.destination]};
    });
    return {rules,runs:db.prepare('SELECT id,rule,created,state,due,attempts,progress,detail FROM runs ORDER BY created DESC LIMIT 100').all(),
      history:db.prepare('SELECT at,run,detail FROM history ORDER BY id DESC LIMIT 100').all()};
  }
  return {create,enable,incoming,schedule,tick,list,cancel,retry,remove,disconnect};
}
