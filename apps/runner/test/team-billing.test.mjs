import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {billing, projectLimit} from '../src/team/billing.mjs';
import {initialize} from '../src/team/workspace.mjs';

function account(t) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec("CREATE TABLE organization(id TEXT PRIMARY KEY); INSERT INTO organization VALUES ('abc');");
  initialize(db);
  db.exec("INSERT INTO oh_folders VALUES('folder','abc','Projects',0,'[]'); INSERT INTO oh_drafts(id,folder) VALUES('draft','folder');");
  return {db,user:{id:'member',name:'Jo'},team:{id:'abc',role:'owner'},origin:'http://127.0.0.1:7421'};
}

test('personal, free and explicitly capped teams do not trigger payments',async t=>{
  const options = account(t);
  assert.equal(await projectLimit({...options,env:{}}),null);
  const capped = {...options,env:{TEAM_PROJECT_LIMIT:'1'}};
  assert.deepEqual(await billing({...capped,action:'status'}),{
    limit:1,count:1,owner:true,sales:null,enabled:false,plan:'Self-hosted',
  });
  await assert.rejects(billing({...capped,action:'checkout'}),/configure billing/);
  await assert.rejects(billing({...capped,action:'status',team:null}),/Choose a team/);
});

test('Stripe checkout is owner-only, resumed in place and never grants access from a return URL',async t=>{
  const options = account(t);
  const env={TEAM_PROJECT_LIMIT:'1',STRIPE_TEAM_PRICE:'price_test',STRIPE_SECRET_KEY:true,TEAM_SALES_EMAIL:'team@example.org'};
  const calls=[];
  let active=false;
  const api={
    prices:{retrieve:async price=>({id:price,active:true,currency:'usd',type:'recurring',unit_amount:450,recurring:{interval:'month',interval_count:1,usage_type:'licensed'}})},
    subscriptions:{list:async ({customer,price})=>{
      assert.equal(customer,'cus_abc');
      return {data:active?[{status:'active',items:{data:[{price:{id:price}}]}}]:[]};
    }},
    customers:{create:async ({metadata})=>({id:'cus_'+metadata.team})},
    checkout:{sessions:{
      create:async (data,opts)=>{calls.push({data,opts});return {id:'cs_abc',url:'https://checkout.stripe.com/start'};},
      retrieve:async id=>({id,status:'open',url:'https://checkout.stripe.com/start'}),
    }},
    billingPortal:{sessions:{create:async ({customer})=>({url:'https://billing.stripe.com/'+customer})}},
    billing:{
      creditBalanceSummaries:{retrieve:async()=>({balances:[{available_balance:{monetary:{currency:'usd',value:75}}}]})},
      creditBalanceTransactions:{list:async()=>({data:[{type:'debit',created:123,debit:{type:'credits_applied',amount:{monetary:{value:25,currency:'usd'}}}}]})},
    },
  };
  const run=(action,role='owner')=>billing({...options,api,env,action,team:{id:'abc',role},data:{customer:'incorrect',success_url:'https://invalid.example'}});
  assert.equal((await run('status')).offer.value,450);
  await assert.rejects(run('checkout','admin'),/owner/);
  await run('checkout'); await run('checkout');
  assert.equal(calls.length,1);
  assert.equal(calls[0].data.success_url,options.origin+'/#/account');
  assert.equal(calls[0].data.customer,'cus_abc');
  assert.ok(calls[0].opts.idempotencyKey);
  assert.equal(await projectLimit({...options,env,api}),1);
  active=true;
  assert.equal(await projectLimit({...options,env,api}),null);
  const summary=await run('status');
  assert.equal(summary.credits.available[0].value,75);
  assert.equal(summary.credits.history[0].kind,'credits_applied');
  assert.equal((await run('status','guest')).credits,undefined);
  await assert.rejects(run('checkout'),/existing/);
  assert.equal((await run('portal')).url,'https://billing.stripe.com/cus_abc');
  api.billingPortal.sessions.create=async()=>({url:'https://billing.stripe.com.example.org/fake'});
  await assert.rejects(run('portal'),/hosted billing/);
});
