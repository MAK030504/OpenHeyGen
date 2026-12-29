import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { organization } from 'better-auth/plugins';
import { adminAc, ownerAc, memberAc } from 'better-auth/plugins/organization/access';
import { audit, clearAccess, initialize, memberships, prune, requireThat, text, workspace } from './workspace.mjs';

const authentication = new Set(['sign-up/email','sign-in/email','sign-out','change-password','revoke-other-sessions']);
const accountEvents = new Map([
  ['sign-out','Signed out'],
  ['change-password','Changed password and signed out other sessions'],
  ['revoke-other-sessions','Signed out other sessions'],
]);
const roles = {owner:ownerAc, admin:adminAc, editor:memberAc, guest:memberAc};
export async function createService({db,origin,secret}) {
  const auth = betterAuth({
    database:db,baseURL:origin,secret,telemetry:{enabled:false},
    emailAndPassword:{enabled:true,minPasswordLength:12,maxPasswordLength:128},
    advanced:{cookiePrefix:'ohTeam',useSecureCookies:origin.startsWith('https:'),ipAddress:{ipAddressHeaders:['x-team-address']}},
    rateLimit:{enabled:true},
    plugins:[organization({roles,invitationExpiresIn:2*86400})],
    databaseHooks:{session:{create:{after:async s=>{
      const user = db.prepare('SELECT id,name FROM user WHERE id=?').get(s.userId);
      if (user) audit(db,user,null,'Signed in');
    }}}},
  });
  await (await getMigrations(auth.options)).runMigrations();
  initialize(db);
  prune(db);
  async function run({path,headers,data}) {
    if (path.startsWith('/api/auth/')) {
      const endpoint = path.slice('/api/auth/'.length);
      requireThat(authentication.has(endpoint),'Unknown account action.',404);
      // Keep the organization endpoints private, especially invitation lists and role changes.
      const event = accountEvents.get(endpoint);
      const session = event && await auth.api.getSession({headers});
      if (endpoint==='sign-up/email') data={email:data.email,name:text(data.name,80),password:data.password};
      if (endpoint==='sign-in/email') data={email:data.email,password:data.password};
      if (endpoint==='change-password') data={currentPassword:data.currentPassword,newPassword:data.newPassword,revokeOtherSessions:true};
      const response = await auth.handler(new Request(origin+path,{method:'POST',headers,body:JSON.stringify(data)}));
      if (session && response.ok) audit(db,session.user,null,event);
      return response;
    }
    const action = path.slice('/team/'.length);
    const session = await auth.api.getSession({headers});
    if (action==='account' && !session) return null;
    requireThat(session,'Sign in again to continue.',401);
    const {user} = session;
    db.prepare('INSERT OR IGNORE INTO oh_preferences(uid) VALUES(?)').run(user.id);
    if (action.startsWith('podcast/')) {
      return (await import('./podcast.mjs')).podcast(db,user,action.slice(8),data);
    }
    const teams = memberships(db,user.id);
    const preferences = db.prepare('SELECT * FROM oh_preferences WHERE uid=?').get(user.id);
    const chosen = teams.find(t=>t.id===data.teamId);
    function select(teamId) {
      db.prepare('UPDATE oh_preferences SET active=? WHERE uid=?').run(teamId,user.id);
      return memberships(db,user.id).find(t=>t.id===teamId) ?? null;
    }
    if (action==='account') return {
      user:{id:user.id,name:user.name,email:user.email,privateEmail:Boolean(preferences.hide_email),notify:Boolean(preferences.notify)},
      history:db.prepare('SELECT at,action,name FROM oh_activity WHERE uid=? AND team IS NULL ORDER BY id DESC LIMIT 100').all(user.id),
      teams,active:teams.find(t=>t.id===preferences.active)?.id ?? null,
    };
    if (action==='privacy') {
      requireThat(typeof data.privateEmail==='boolean' && typeof data.notify==='boolean','Choose your privacy preferences.');
      db.prepare('UPDATE oh_preferences SET hide_email=?,notify=? WHERE uid=?').run(Number(data.privateEmail),Number(data.notify),user.id);
      audit(db,user,null,'Updated privacy and notifications');
      return;
    }
    if (action==='select') {
      requireThat(data.teamId===null || chosen,'You no longer belong to this team.',403);
      return select(data.teamId);
    }
    if (action==='create-team') {
      const team = await auth.api.createOrganization({headers,body:{name:text(data.name),slug:'team-'+randomUUID()}});
      db.prepare('INSERT INTO oh_folders VALUES(?,?,?,?,?)').run(randomUUID(),team.id,'Projects',0,'[]');
      audit(db,user,team.id,'Created workspace');
      return select(team.id);
    }
    if (action==='invitation') {
      const invitation = await auth.api.getInvitation({headers,query:{id:text(data.id)}});
      const sender = db.prepare('SELECT name FROM user WHERE id=?').get(invitation.inviterId);
      return {team:invitation.organizationName,role:invitation.role,sender:sender?.name,expiresAt:invitation.expiresAt};
    }
    if (action==='reject') {
      await auth.api.rejectInvitation({headers,body:{invitationId:text(data.id)}});
      audit(db,user,null,'Declined a team invitation');
      return;
    }
    if (action==='accept') {
      const {member} = await auth.api.acceptInvitation({headers,body:{invitationId:text(data.id)}});
      audit(db,user,member.organizationId,'Joined workspace');
      return select(member.organizationId);
    }
    if (action.startsWith('billing/')) {
      requireThat(data.teamId==null || chosen,'Only team members can see billing.',403);
      const {billing} = await import('./billing.mjs');
      return billing({action:action.slice(8),data,user,team:chosen ?? null,db,origin});
    }
    requireThat(chosen,'Your team access changed. Choose another workspace.',403);
    const teamId = chosen.id;
    if (action==='leave') {
      requireThat(chosen.role!=='owner','The workspace must keep its owner.',403);
      await auth.api.leaveOrganization({headers,body:{organizationId:teamId}});
      clearAccess(db,teamId,user.id);
      audit(db,user,teamId,'Left workspace');
      return select(null);
    }
    if (['invite','cancel','role','remove'].includes(action)) {
      requireThat(['owner','admin'].includes(chosen.role),'Ask an administrator to manage team access.',403);
      if (['invite','role'].includes(action)) {
        requireThat(['admin','editor','guest'].includes(data.role) && (data.role!=='admin'||chosen.role==='owner'),
          'Only the owner can appoint administrators.',403);
      }
      if (action==='invite') {
        const invitation = await auth.api.createInvitation({headers,body:{organizationId:teamId,email:text(data.email,254),role:data.role}});
        audit(db,user,teamId,'Invited a new ' + data.role);
        return {id:invitation.id};
      }
      const id = text(data.id);
      if (action==='cancel') {
        requireThat(db.prepare("SELECT id FROM invitation WHERE organizationId=? AND id=? AND inviterId=? AND status='pending'").get(teamId,id,user.id),'Refresh your invitation list.');
        await auth.api.cancelInvitation({headers,body:{invitationId:id}});
        audit(db,user,teamId,'Withdrew an invitation');
        return;
      }
      const target = db.prepare('SELECT * FROM member WHERE organizationId=? AND id=?').get(teamId,id);
      requireThat(target && target.userId!==user.id && target.role!=='owner' && (target.role!=='admin'||chosen.role==='owner'),
        'You cannot change this person’s access.',403);
      if (action==='role') await auth.api.updateMemberRole({headers,body:{organizationId:teamId,memberId:id,role:data.role}});
      else await auth.api.removeMember({headers,body:{organizationId:teamId,memberIdOrEmail:id}});
      clearAccess(db,teamId,target.userId);
      const {name} = db.prepare('SELECT name FROM user WHERE id=?').get(target.userId);
      audit(db,user,teamId,action==='role' ? 'Changed ' + name + ' to ' + data.role : 'Removed ' + name);
      return;
    }
    const limit = action==='create' ? await (await import('./billing.mjs')).projectLimit({db,team:chosen}) : null;
    const checks = ['policy','save','create'].includes(action) ? await import('./brand-policy.mjs') : {};
    db.exec('BEGIN IMMEDIATE');
    try {
      if (action==='create' && limit!==null) {
        const {count}=db.prepare('SELECT count(*) AS count FROM oh_drafts d JOIN oh_folders f ON f.id=d.folder WHERE f.team=?').get(teamId);
        requireThat(count<limit,'This workspace is full. Check the project limit in your account.',409);
      }
      const result = workspace({db,user,teamId,action,data,...checks});
      db.exec('COMMIT');
      return result;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return run;
}
