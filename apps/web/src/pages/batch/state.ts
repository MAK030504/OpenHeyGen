import { key, localValue } from '../common/local.ts';

export type BatchRow = { id:string; status:'pending'|'paused'|'failed'|'done'; output:string };
export const batchRows = localValue('ov.batch.queue.v1', raw => {
  const rows: BatchRow[] = [], seen=new Set<string>();
  for(const item of Array.isArray(raw)?raw:[]) {
    // Older versions saved just the ids of unfinished projects.
    const id=key(typeof item==='string'?item:item?.id);
    if(!id || seen.has(id)) continue;
    seen.add(id);
    const output=typeof item==='string'?'legacy':key(item?.output);
    const status=item?.status==='done' && output ? 'done'
      : item?.status==='failed' ? 'failed' : item?.status==='paused' ? 'paused' : 'pending';
    rows.push({id,output,status});
  }
  return rows;
});
export const pendingIds=(rows:BatchRow[])=>rows.filter(r=>r.status!=='done').map(r=>r.id);
export const queue = {get:()=>pendingIds(batchRows.get())};

export async function exclusive(work:()=>Promise<void>) {
  if(!navigator.locks) return work();
  await navigator.locks.request('ov.batch.run', {ifAvailable:true}, async lock=>{
    if (!lock) throw Error('Another tab is processing a batch.');
    await work();
  });
}

export async function forgetBatch() {
  await exclusive(async()=>{
    if(confirm('Forget the queue? Saved projects and exports stay in this browser.')) batchRows.set([]);
  });
}
