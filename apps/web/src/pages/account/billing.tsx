import { Button, Notice } from '@openheygen/ui-theme';
import { useCallback, useEffect, useState } from 'react';
import { useApp, useCollection, useProjects } from '../../services.tsx';
import { request } from '../team/client.ts';
import { useTask } from '../common/use-task.ts';
import { STAGE_NAMES } from '../common/sources.tsx';
import { costNote } from '../settings/cost.ts';
import type { Stage } from '@openheygen/contracts';

type Amount = {currency:string;value:number};
type Recurring = Amount & {period:number;interval:string};
interface Plan {
  plan:string;count:number;limit:number|null;owner:boolean;enabled:boolean;sales:string|null;
  portal?:boolean;state?:string;ends?:number|null;
  offer?:Recurring;offerUnavailable?:boolean;recurring?:Recurring;renews?:number;
  credits?:{available:Amount[];history:Array<Amount & {created:number;kind:string}>}|null;
}
function rate(offer:Recurring) {
  return amount(offer)+' every '+(offer.period===1 ? offer.interval : offer.period+' '+offer.interval+'s');
}
function amount({currency,value}:Amount) {
  const format = new Intl.NumberFormat(undefined,{style:'currency',currency});
  const digits = ['isk','ugx'].includes(currency) ? 2 : format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(value/10**digits);
}

export function LocalUsage() {
  const projects = useProjects(), videos = useCollection('exports');
  const {settings,providers} = useApp();
  return <section className="pg-panel team-box">
    <h2>Usage on this device</h2>
    {projects && videos && <p>{projects.length} saved projects · {videos.length} exports in this browser</p>}
    <p>Local projects use no subscription credits. External services bill your own account separately.</p>
    <details><summary>Selected services and estimates</summary>
      {(Object.keys(STAGE_NAMES) as Stage[]).map(stage=>{
        const provider = providers.find(p=>p.manifest.id===settings.sources[stage]);
        return <p key={stage}><a href={'#/settings?advanced=1&stage='+stage}>{STAGE_NAMES[stage]}</a>{' · '}
          {provider ? provider.manifest.name+' · '+costNote(provider,stage,settings.resolution) : 'No service selected'}</p>;
      })}
    </details>
  </section>;
}

export function BillingPanel({teamId}:{teamId?:string}) {
  return <><LocalUsage/>{teamId && <TeamPlan key={teamId} teamId={teamId}/>}</>;
}
function TeamPlan({teamId}:{teamId:string}) {
  const [plan,show] = useState<Plan>();
  const {busy,run,error} = useTask();
  const refresh = useCallback(()=>{
    void run(async({signal})=>{
      show(undefined);
      const next = await request<Plan>('billing/status',{teamId},signal);
      if (!signal.aborted) show(next);
    });
  },[run,teamId]);
  useEffect(()=>{
    refresh();
    const returned=(event:PageTransitionEvent)=>{ if (event.persisted) refresh(); };
    addEventListener('pageshow',returned);
    return ()=>removeEventListener('pageshow',returned);
  },[refresh]);
  function open(action:'checkout'|'portal') {
    void run(async({signal})=>{
      const {url} = await request<{url:string}>('billing/'+action,{teamId},signal);
      if (!/^https:\/\/(?:checkout|billing)\.stripe\.com\//.test(url)) throw Error('Check the billing address with the workspace owner.');
      if (!signal.aborted) location.assign(url);
    });
  }
  return <section className="pg-panel team-box" aria-busy={busy}>
    <h2>Team plan</h2>
    {plan && <>
      <p>{plan.plan}{plan.state && ' · '+plan.state.replaceAll('_',' ')} · {plan.count} shared projects
        {plan.limit===null?' · No project limit':' out of '+plan.limit}</p>
      {plan.recurring && <p>Base price · {rate(plan.recurring)} before taxes and discounts. See invoices for the final amount.</p>}
      {plan.ends ? <p>Scheduled to end {new Date(plan.ends*1000).toLocaleDateString()}</p>
        : plan.renews && <p>Current billing period ends {new Date(plan.renews*1000).toLocaleDateString()}</p>}
      {plan.limit!==null && plan.count>=plan.limit && <p role="status">The team is at its project limit. Administrators can remove old copies in <a href="#/projects?team=1">Team projects</a>. Existing drafts and local work are still available.</p>}
      {plan.credits && <>
        <h3>Metered billing credits</h3>
        <p>{plan.credits.available.map(amount).join(' · ') || 'No credit grants on this account.'}</p>
        {!!plan.credits.history.length && <details><summary>Recent credit activity</summary>
          <ul>{plan.credits.history.map((entry,i)=><li key={i}>{new Date(entry.created*1000).toLocaleDateString()} · {entry.kind.replaceAll('_',' ')} · {amount(entry)}</li>)}</ul>
        </details>}
      </>}
      {plan.credits===null && <p>Credit history is unavailable. Refresh the plan or check your billing portal.</p>}
      {plan.owner && plan.offer && <div>
        <p>Remove the shared project limit for {rate(plan.offer)}. Review taxes and the recurring charge on Stripe before paying.</p>
        <Button disabled={busy} onClick={()=>open('checkout')}>Review checkout on Stripe</Button>
      </div>}
      {plan.offerUnavailable && <p>Checkout is unavailable. Ask the host to check the recurring price and billing connection.</p>}
      {plan.owner && plan.portal && <Button disabled={busy} onClick={()=>open('portal')}>Manage subscription and invoices</Button>}
      {!plan.owner && <p>Only the team owner can manage billing.</p>}
      {plan.owner && !plan.enabled && <details><summary>Advanced · enable hosted billing</summary>
        <p>To offer a paid team plan, set TEAM_PROJECT_LIMIT to the free project allowance. Configure STRIPE_SECRET_KEY and STRIPE_TEAM_PRICE for a fixed recurring price on the workspace server. Enable the Stripe customer portal. Set TEAM_SALES_EMAIL for sales inquiries. Restart the workspace server.</p>
      </details>}
      {plan.sales && <a href={'mailto:'+plan.sales+'?subject=Team%20workspace%20inquiry'}>Contact sales by email</a>}
    </>}
    {busy && <p role="status">Checking billing…</p>}
    {error && <Notice tone="danger">{error}</Notice>}
    <Button disabled={busy} onClick={refresh}>Refresh plan</Button>
  </section>;
}
