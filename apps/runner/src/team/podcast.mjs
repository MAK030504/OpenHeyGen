// Better Auth authenticates the session in service.mjs. This grant conveys a
// portrait only. Inviting somebody never gives them access to project files.
import { randomUUID, createHash } from 'node:crypto';
import { identify } from '../media.mjs';
import { requireThat, text, audit } from './workspace.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const day = 86_400_000;

export function podcast(db,user,action,data,now=Date.now()) {
  db.exec(`CREATE TABLE IF NOT EXISTS podcast_grant(
    id TEXT PRIMARY KEY, host TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
    address TEXT NOT NULL, token TEXT, guest TEXT REFERENCES user(id) ON DELETE CASCADE,
    title TEXT, speaker TEXT, portrait BLOB, mime TEXT, approved INTEGER, expires INTEGER
  )`);
  db.prepare('DELETE FROM podcast_grant WHERE expires<=?').run(now);
  const address=user.email.toLowerCase();
  const log=event=>audit(db,user,null,event);
  if (action==='list') {
    return db.prepare(`SELECT g.id,g.title,g.speaker,g.expires,g.approved,g.host=? AS hosting,
        CASE WHEN g.host=? THEN g.address ELSE u.name END AS contact
        FROM podcast_grant g JOIN user u ON u.id=g.host
        WHERE g.host=? OR g.guest=? ORDER BY expires DESC`).all(user.id,user.id,user.id,user.id);
  }
  if (action==='invite') {
    const email=text(data.email,254).toLowerCase();
    requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email!==address,'Use another person’s email address.');
    const count=db.prepare('SELECT count(*) AS total FROM podcast_grant WHERE host=?').get(user.id);
    requireThat(count.total<20,'Withdraw an older invitation before adding another.');
    const id=randomUUID(), token=randomUUID();
    db.prepare('INSERT INTO podcast_grant(id,host,address,token,title,expires) VALUES(?,?,?,?,?,?)')
      .run(id,user.id,email,digest(token),text(data.title),now+7*day);
    log('Invited a podcast guest');
    return {id,token};
  }
  if (action==='accept' || action==='review' || action==='decline') {
    const invitation=db.prepare(`SELECT g.id,g.host,g.title,u.name FROM podcast_grant g JOIN user u ON u.id=g.host
      WHERE g.address=? AND g.token=? AND g.guest IS NULL`).get(address,digest(text(data.token)));
    requireThat(invitation && invitation.host!==user.id,'Use the invited account and an active invitation link.',403);
    if (action==='review') return {name:invitation.name,title:invitation.title};
    if (action==='decline') {
      db.prepare('DELETE FROM podcast_grant WHERE id=?').run(invitation.id);
      log('Declined a podcast invitation');
      return;
    }
    requireThat(data.consent===true,'Confirm permission to share this portrait.');
    requireThat(typeof data.image==='string' && data.image.length<=6_000_000,'Choose a smaller portrait.');
    const bytes=Buffer.from(data.image,'base64');
    const picture=identify(bytes,'image');
    requireThat(picture && ['png','jpg','webp'].includes(picture.ext),'Choose a JPEG, PNG or WebP image.');
    db.prepare(`UPDATE podcast_grant SET token=NULL,guest=?,speaker=?,portrait=?,mime=?,approved=?,expires=?
      WHERE id=?`).run(user.id,text(data.name),bytes,picture.mime,now,now+30*day,invitation.id);
    log('Shared a podcast portrait');
    return;
  }
  const id=text(data.id);
  if (action==='withdraw') {
    const removed=db.prepare('DELETE FROM podcast_grant WHERE id=? AND (host=? OR guest=?)').run(id,user.id,user.id);
    requireThat(removed.changes,'This invitation is no longer available.',404);
    log('Withdrew podcast access');
    return;
  }
  requireThat(action==='photo','Unknown guest action.',404);
  const grant=db.prepare('SELECT speaker,portrait,mime,approved,expires FROM podcast_grant WHERE host=? AND id=? AND guest IS NOT NULL')
    .get(user.id,id);
  requireThat(grant,'Guest permission is missing or expired. Request a new invitation.',403);
  return {name:grant.speaker,approved:grant.approved,expires:grant.expires,mime:grant.mime,image:Buffer.from(grant.portrait).toString('base64')};
}
