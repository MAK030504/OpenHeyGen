import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import test from 'node:test';
import { podcast } from '../src/team/podcast.mjs';

test('podcast portraits require the invited account, one-use link and affirmative consent on every grant',()=>{
  const db=new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE user(id TEXT PRIMARY KEY,name TEXT);
      CREATE TABLE oh_activity(team TEXT,uid TEXT,name TEXT,action TEXT,at INTEGER);
      INSERT INTO user VALUES('a','Host'),('b','Guest'),('c','Bystander');`);
    const call=(uid,action,data={},now=1000)=>podcast(db,{id:uid,email:uid+'@example.org',name:uid},action,data,now);
    const invite=()=>call('a','invite',{email:'b@example.org',title:'Gardening'});
    const {id,token}=invite();
    assert.equal(call('a','list')[0].token,undefined);
    assert.throws(()=>call('c','review',{token}),/invited account/);
    assert.throws(()=>call('a','photo',{id}),/permission/);
    assert.equal(call('b','review',{token}).name,'Host');
    const image=Buffer.from([255,216,255,217]).toString('base64');
    const payload={token,name:'Guest',image};
    assert.throws(()=>call('b','accept',payload),/Confirm/);
    assert.throws(()=>call('b','accept',{...payload,image:'eA==',consent:true}),/JPEG/);
    call('b','accept',{...payload,consent:true});
    assert.throws(()=>call('b','accept',{...payload,consent:true}),/invited account/);
    assert.equal(call('a','photo',{id}).image,image);
    assert.throws(()=>call('c','photo',{id}),/permission/);
    assert.throws(()=>call('c','withdraw',{id}),/available/);
    call('b','withdraw',{id});
    assert.throws(()=>call('a','photo',{id}),/permission/);
    const pending=invite();
    call('a','withdraw',pending);
    assert.throws(()=>call('b','review',pending),/invited account/);
    assert.throws(()=>call('b','review',invite(),1000+8*86_400_000),/invited account/);
  } finally {db.close();}
});
