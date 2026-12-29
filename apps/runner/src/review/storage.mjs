import { DatabaseSync } from 'node:sqlite';
import { coverage, watched } from './player/played.mjs';

export const validId = id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id);
export const clean = (text, max) => typeof text === 'string' ? text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').trim().slice(0,max) : '';
export const signs = ['❤️','👍','👏','🤔','😂','👎'];

export function reviewStorage(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS video(
      id TEXT PRIMARY KEY, source TEXT, title TEXT, seconds REAL, mime TEXT, captions TEXT, secret TEXT,
      expires INTEGER, embed TEXT, download INTEGER, comments TEXT, state TEXT, created INTEGER
    );
    CREATE TABLE IF NOT EXISTS feedback(
      video TEXT REFERENCES video ON DELETE CASCADE, id TEXT, time REAL, author TEXT, text TEXT, reaction INTEGER,
      reply TEXT, status TEXT, created INTEGER, publisher INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(video,id)
    );
    CREATE TABLE IF NOT EXISTS play(
      video TEXT REFERENCES video ON DELETE CASCADE, id TEXT, visitor TEXT, seq INTEGER,
      seconds REAL, coverage REAL, intervals TEXT, PRIMARY KEY(video,id)
    );
    CREATE TABLE IF NOT EXISTS action(
      video TEXT REFERENCES video ON DELETE CASCADE, id TEXT, kind TEXT, PRIMARY KEY(video,id)
    );
  `);
  if (!db.prepare('PRAGMA table_info(feedback)').all().some(column => column.name === 'publisher')) {
    db.exec('ALTER TABLE feedback ADD COLUMN publisher INTEGER NOT NULL DEFAULT 0');
  }
  const publicFields = 'id, source, title, seconds, expires, embed, download, comments, state, created, secret IS NOT NULL AS locked';
  const selected = db.prepare('SELECT * FROM video WHERE id = ?');
  const summary = db.prepare('SELECT ' + publicFields + ' FROM video WHERE id = ?');
  const all = db.prepare('SELECT ' + publicFields + ' FROM video ORDER BY created DESC');
  const visible = db.prepare(`SELECT id,time,author,text,reaction,reply,status,created,publisher FROM feedback f
    WHERE video = ? AND (? OR (status='visible' AND (reply IS NULL OR EXISTS
      (SELECT 1 FROM feedback p WHERE p.video=f.video AND p.id=f.reply AND p.status='visible')))) ORDER BY created,rowid`);
  const action = db.prepare('INSERT OR IGNORE INTO action VALUES(?,?,?)');
  const plays = db.prepare(`INSERT INTO play VALUES(?,?,?,?,?,?,?) ON CONFLICT(video,id) DO UPDATE SET
    seq=excluded.seq,seconds=excluded.seconds,coverage=excluded.coverage,intervals=excluded.intervals
    WHERE excluded.seq > play.seq AND excluded.visitor=play.visitor AND excluded.seconds >= play.seconds
      AND excluded.coverage >= play.coverage`);
  return {
    close: () => db.close(),
    create(row) {
      db.prepare("INSERT INTO video VALUES(?,?,?,?,?,?,?,?,?,?,?,'draft',?)")
        .run(row.id,row.source,row.title,row.seconds,row.mime,row.captions,row.secret,
          row.expires,row.embed,Number(row.download),row.comments,row.created);
    },
    get: id => selected.get(id),
    summary: id => summary.get(id),
    list: () => all.all(),
    uploaded: id => db.prepare("UPDATE video SET state='uploaded' WHERE id=? AND state='draft'").run(id).changes,
    publish: (id, now) => db.prepare(`UPDATE video SET state='live' WHERE id=? AND state='uploaded'
      AND (expires IS NULL OR expires>?)`).run(id,now).changes,
    revoke: id => db.prepare("UPDATE video SET state='revoked' WHERE id=?").run(id),
    purge: id => db.prepare('DELETE FROM video WHERE id=?').run(id),
    feedback: (id, owner=false) => visible.all(id,Number(owner)),
    submit(row, body, now, publisher=false) {
      const reaction = body.reaction === true, text = clean(body.text,1500);
      if (!validId(body.id) || !text || (reaction && !signs.includes(text))) return false;
      const parent = validId(body.reply) && db.prepare(
        "SELECT time FROM feedback WHERE video=? AND id=? AND status='visible' AND reaction=0 AND reply IS NULL"
      ).get(row.id,body.reply);
      if ((publisher || body.reply != null) && !parent) return false;
      const time = publisher ? parent.time : body.time;
      if (!Number.isFinite(time) || time < 0 || time > row.seconds + 1) return false;
      if (db.prepare('SELECT count(*) AS n FROM feedback WHERE video=?').get(row.id).n >= 5000) return false;
      db.prepare('INSERT OR IGNORE INTO feedback VALUES(?,?,?,?,?,?,?,?,?,?)').run(row.id,body.id,
        Math.min(row.seconds,time),publisher ? 'Publisher' : clean(body.author,60) || 'Guest',text,Number(reaction),
        body.reply ?? null,!publisher && row.comments === 'moderated' ? 'pending' : 'visible',now,Number(publisher));
      return true;
    },
    moderate(video, id, status) {
      if (status === 'delete') {
        return db.prepare('DELETE FROM feedback WHERE video=? AND (id=? OR reply=?)').run(video,id,id).changes;
      }
      if (!['hidden','visible'].includes(status)) return false;
      return db.prepare('UPDATE feedback SET status=? WHERE video=? AND id=?').run(status,video,id).changes;
    },
    action(video, id, kind) { action.run(video,id,kind); },
    update(row, body) {
      const {id, visitor, seq, seconds, intervals} = body;
      if (!validId(id) || !validId(visitor) || !Number.isSafeInteger(seq) || seq < 1 ||
        !Number.isFinite(seconds) || seconds < 0 || seconds > 86400 ||
        !Array.isArray(intervals) || intervals.length > 1000 ||
        intervals.some(i => !Number.isFinite(i?.start) || !Number.isFinite(i?.end) || i.start < 0 || i.end < i.start)) return false;
      const merged = coverage(intervals,row.seconds);
      const unique = watched(merged);
      if (unique > seconds + .01 || (seconds > 0 && !merged.length)) return false;
      plays.run(row.id,id,visitor,seq,seconds,unique,JSON.stringify(merged));
      return true;
    },
    stats(row) {
      const totals = db.prepare(`SELECT count(*) AS plays, count(DISTINCT visitor) AS visitors,
        coalesce(sum(seconds),0) AS total, coalesce(avg(seconds),0) AS average,
        coalesce(sum(coverage >= ? * .95),0) AS completed,
        coalesce(avg(coverage),0)/? AS fraction FROM play WHERE video=?`).get(row.seconds,row.seconds,row.id);
      const actions = db.prepare(`SELECT count(*) FILTER (WHERE kind='download') AS downloads,
        count(*) FILTER (WHERE kind='copy') AS copies FROM action WHERE video=?`).get(row.id);
      return {...totals,...actions};
    },
  };
}
