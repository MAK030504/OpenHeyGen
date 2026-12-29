import { problem, replaceSteps, tools, type Plan, type Result, type Step } from './plan.ts';

export type Progress = (note:string, fraction?:number)=>void;
export type Execute = (step:Step, plan:Plan, signal:AbortSignal, report:Progress)=>Promise<{ assetId:string; name:string; projectId?:string }>;
export const reason = (error:unknown) => error instanceof Error
  ? error.name==='QuotaExceededError' ? 'Free some browser storage, then try again.' : error.message
  : 'This step could not finish. Try it again.';

/** Save only checkpoints. Intermediate progress messages can arrive once per frame. */
export async function runSteps(
  original:Plan, from:number, signal:AbortSignal, execute:Execute,
  checkpoint:(plan:Plan)=>Plan, progress:(plan:Plan)=>void,
) {
  if (from<0 || from>=original.steps.length || original.steps.some((_,i)=>problem(original.steps,i))) throw Error('Fix the highlighted steps first.');
  if (original.steps.slice(0,from).some(s=>original.results[s.id]?.state!=='done')) throw Error('Run the incomplete steps first.');
  let plan=replaceSteps(original,original.steps,from);
  for (const step of plan.steps.slice(from)) {
    const withResult=(result:Result)=>({...plan,results:{...plan.results,[step.id]:result}});
    plan=checkpoint(withResult({ state:'working',note:'Starting…' }));
    let output:Awaited<ReturnType<Execute>>;
    try {
      signal.throwIfAborted();
      output=await execute(step,plan,signal,(note,fraction)=>{
        if (!signal.aborted && plan.results[step.id]?.state==='working') progress(withResult({ state:'working',note,fraction }));
      });
      signal.throwIfAborted();
    } catch (e) {
      const note=step.kind==='image'||step.kind==='edit' ? 'Stopped waiting. The image may still finish on your computer.' : 'Stopped. Continue when ready.';
      return checkpoint(withResult(signal.aborted?{ state:'stopped',note }:{ state:'failed',note:reason(e) }));
    }
    plan=checkpoint(withResult({ state:'done',note:tools[step.kind].label+' ready',...output }));
  }
  return plan;
}
