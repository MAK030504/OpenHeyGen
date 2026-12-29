import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createService } from '../src/team/service.mjs';

// No listeners, mail, external accounts or real credentials. The Better Auth
// handler, migrations, cookie and organization plugin all run in memory.
test('session, private workspace, invitation lifecycle, access loss and account security',async t=>{
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const origin = 'http://127.0.0.1:7421';
  const run = await createService({db,origin,secret:randomBytes(48).toString('base64')});
  async function client(name) {
    const email = name+'@example.org';
    const headers = new Headers({origin,'content-type':'application/json','x-team-address':'127.0.0.1'});
    const auth = async (route,data={})=>{
      const response = await run({path:'/api/auth/'+route,headers,data});
      assert.equal(response.status,200,await response.text());
      const cookies = response.headers.getSetCookie();
      if (cookies.length) headers.set('cookie',cookies.map(x=>x.split(';')[0]).join('; '));
    };
    const call = (route,data={})=>run({path:'/team/'+route,headers,data});
    assert.equal(await call('account'),null);
    const password = randomBytes(20).toString('hex');
    await auth('sign-up/email',{email,name,password});
    const profile = await call('account');
    assert.equal(profile.user.privateEmail,true);
    assert.equal(profile.history[0].action,'Signed in');
    return {call,auth,email,password};
  }
  const owner = await client('owner');
  const reviewer = await client('reviewer');
  const {id:teamId} = await owner.call('create-team',{name:'Launch'});
  await assert.rejects(reviewer.call('board',{teamId}),/access/);
  const invite = async()=>owner.call('invite',{email:reviewer.email,role:'guest',teamId});
  const first = await invite();
  assert.equal((await owner.call('board',{teamId})).invitations[0].id,first.id);
  await owner.call('cancel',{teamId,id:first.id});
  await assert.rejects(reviewer.call('accept',first));
  const next = await invite();
  assert.equal((await reviewer.call('accept',next)).role,'guest');
  await assert.rejects(reviewer.call('accept',next));
  let board = await reviewer.call('board',{teamId});
  assert.deepEqual(board.folders,[]);
  assert.deepEqual(board.invitations,[]);
  assert.equal(board.members.find(m=>m.role==='owner').email,null);
  await reviewer.call('privacy',{privateEmail:false,notify:false});
  board = await owner.call('board',{teamId});
  const member = board.members.find(m=>m.role==='guest');
  assert.equal(member.email,reviewer.email);
  await owner.call('role',{teamId,id:member.id,role:'editor'});
  assert.equal((await reviewer.call('board',{teamId})).folders.length,1);
  await owner.call('remove',{teamId,id:member.id});
  await assert.rejects(reviewer.call('board',{teamId}),/access/);
  const password = randomBytes(20).toString('hex');
  await reviewer.auth('change-password',{currentPassword:reviewer.password,newPassword:password,revokeOtherSessions:true});
  await reviewer.auth('sign-out');
  assert.equal(await reviewer.call('account'),null);
  await reviewer.auth('sign-in/email',{email:reviewer.email,password});
  assert.equal((await reviewer.call('account')).user.notify,false);
});
