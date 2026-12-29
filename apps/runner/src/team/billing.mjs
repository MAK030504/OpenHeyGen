// Optional, server-only Stripe adapter. The authenticated team, never a client-supplied
// customer, owns the subscription. Personal drafts are always independent of billing.
import Stripe from 'stripe';
import { RunnerError } from '../errors.mjs';
import { audit, requireThat } from './workspace.mjs';

function configuration(env) {
  const limit = env.TEAM_PROJECT_LIMIT;
  const base = limit ? Number(limit) : null;
  requireThat(base === null || (Number.isSafeInteger(base) && base >= 0),
    'Ask the host to set a whole number for the workspace project limit.', 503);
  const price = env.STRIPE_TEAM_PRICE;
  const enabled = Boolean(env.STRIPE_SECRET_KEY && price && base !== null);
  const sales = /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(env.TEAM_SALES_EMAIL ?? '') ? env.TEAM_SALES_EMAIL : null;
  return {base, enabled, price, sales};
}

function record(db, teamId) {
  db.exec(`CREATE TABLE IF NOT EXISTS oh_billing (
    team TEXT PRIMARY KEY REFERENCES organization(id) ON DELETE CASCADE,
    customer TEXT UNIQUE NOT NULL, checkout TEXT
  )`);
  return db.prepare('SELECT customer,checkout FROM oh_billing WHERE team=?').get(teamId);
}

async function remote(job) {
  try { return await job(); }
  catch (error) {
    if (error instanceof RunnerError) throw error;
    throw new RunnerError(503,'billing','Billing could not be confirmed. Refresh your plan before retrying or ask your host to check the billing connection.');
  }
}
const client = env => new Stripe(env.STRIPE_SECRET_KEY,{timeout:10000,maxNetworkRetries:1,telemetry:false});
const fixedPrice = p => p.active && p.type==='recurring' && p.recurring?.usage_type==='licensed' && p.unit_amount!=null;
async function subscription(api, customer, price) {
  if (!customer) return null;
  const {data} = await api.subscriptions.list({customer, price, status:'all', limit:100});
  const live = data.filter(s => !['canceled','incomplete_expired'].includes(s.status)
    && s.items.data.some(item => item.price.id===price));
  return live.find(entitled) ?? live[0] ?? null;
}
const entitled = sub => sub?.status==='active' || sub?.status==='trialing';

export async function projectLimit({db,team,env=process.env,api}) {
  const config = configuration(env);
  if (!config.enabled) return config.base;
  const customer = record(db,team.id)?.customer;
  if (!customer) return config.base;
  const sub = await remote(()=>subscription(api ?? client(env),customer,config.price));
  return entitled(sub) ? null : config.base;
}

async function credits(api, customer) {
  const [summary, rows] = await Promise.all([
    api.billing.creditBalanceSummaries.retrieve({customer,filter:{type:'applicability_scope',applicability_scope:{price_type:'metered'}}}),
    api.billing.creditBalanceTransactions.list({customer,limit:10}),
  ]);
  return {
    available:summary.balances.map(b=>b.available_balance.monetary).filter(Boolean),
    history:rows.data.flatMap(row=>{
      const detail = row.type==='credit' ? row.credit : row.debit;
      return detail?.amount.monetary ? [{created:row.created,kind:detail.type,...detail.amount.monetary}] : [];
    }),
  };
}

function hosted(url) {
  requireThat(typeof url==='string' && /^https:\/\/(?:checkout|billing)\.stripe\.com\//.test(url),
    'Ask your host to enable Stripe-hosted billing pages.',503);
  return {url};
}
export async function billing({action,team,db,user,origin,env=process.env,api}) {
  requireThat(team,'Choose a team before opening its plan.');
  const {enabled,price,base,sales} = configuration(env);
  const owner = team.role==='owner';
  const {count} = db.prepare('SELECT count(*) AS count FROM oh_drafts d JOIN oh_folders f ON f.id=d.folder WHERE f.team=?').get(team.id);
  const current = {count,owner,sales,limit:base,plan:'Self-hosted',enabled};
  if (action!=='status') {
    requireThat(owner,'Only the workspace owner can change billing.',403);
    requireThat(['checkout','portal'].includes(action) && enabled,'Ask your workspace host to configure billing first.',409);
  }
  if (!enabled) return current;
  return remote(async()=>{
    api ??= client(env);
    let row = record(db,team.id);
    const returnURL = new URL('/#/account', origin).href;
    if (action==='portal') {
      requireThat(row,'No billing account has been connected to this team.',409);
      const link = hosted((await api.billingPortal.sessions.create({customer:row.customer,return_url:returnURL})).url);
      audit(db,user,team.id,'Opened billing portal');
      return link;
    }
    const sub = await subscription(api,row?.customer,price);
    if (action==='status') {
      const active = entitled(sub);
      const result = {...current,plan:active?'Team subscription':current.plan,limit:active?null:base,
        state:sub?.status,ends:sub?.cancel_at ?? null};
      if (!owner) return result;
      if (row) {
        result.portal = true;
        result.credits = await credits(api,row.customer).catch(()=>null);
      }
      const item = sub?.items.data.find(i=>i.price.id===price);
      if (item && item.price.recurring && item.price.unit_amount!=null) {
        const p = item.price;
        result.recurring = {currency:p.currency,value:p.unit_amount*(item.quantity ?? 1),interval:p.recurring.interval,period:p.recurring.interval_count};
        result.renews = item.current_period_end;
        if (sub.cancel_at_period_end) result.ends ??= result.renews;
      } else if (!sub) {
        const p = await api.prices.retrieve(price).catch(()=>null);
        if (p && fixedPrice(p)) result.offer = {currency:p.currency,value:p.unit_amount,interval:p.recurring.interval,period:p.recurring.interval_count};
        else result.offerUnavailable = true;
      }
      return result;
    }
    requireThat(!sub,'Manage the existing subscription in your billing portal.',409);
    const offer = await api.prices.retrieve(price);
    requireThat(fixedPrice(offer),
      'Ask your host to configure a fixed recurring price.',409);
    if (!row) {
      const customer = await api.customers.create({metadata:{team:team.id}}, {idempotencyKey:'oh-team-'+team.id});
      db.prepare('INSERT OR IGNORE INTO oh_billing(team,customer) VALUES(?,?)').run(team.id,customer.id);
      row = record(db,team.id);
    }
    if (row.checkout) {
      const last = await api.checkout.sessions.retrieve(row.checkout);
      if (last.status==='open') {
        requireThat(!last.metadata?.price || last.metadata.price===price,'The team price changed. Ask the host to expire the previous checkout, then refresh.',409);
        return hosted(last.url);
      }
      if (last.status==='complete' && last.subscription) {
        const previous = await api.subscriptions.retrieve(last.subscription);
        requireThat(['canceled','incomplete_expired'].includes(previous.status),'Refresh the plan before opening checkout again.',409);
      }
    }
    const checkout = await api.checkout.sessions.create({
      mode:'subscription',customer:row.customer,line_items:[{price,quantity:1}],
      success_url:returnURL,cancel_url:returnURL,client_reference_id:team.id,
      metadata:{price},subscription_data:{metadata:{team:team.id}},
    }, {idempotencyKey:['oh-checkout',row.customer,price,row.checkout ?? 'first'].join('-')});
    db.prepare('UPDATE oh_billing SET checkout=? WHERE team=?').run(checkout.id,team.id);
    audit(db,user,team.id,'Opened hosted checkout');
    return hosted(checkout.url);
  });
}
