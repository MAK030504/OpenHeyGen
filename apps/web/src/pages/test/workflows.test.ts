// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { addStep, createPlan, problem, readPlan, replaceSteps, savedPlans, workflowAssets, writePlan, type Plan } from '../workflows/plan.ts';
import { runSteps, type Execute } from '../workflows/run.ts';

beforeEach(()=>localStorage.clear());
const complete:Execute=async step=>({assetId:step.id,name:'result'});
const run=(plan:Plan,from=0,execute=complete,controller=new AbortController())=>
  runSteps(plan,from,controller.signal,execute,writePlan,vi.fn());

it('blocks a later, missing, wrong-type or circular source before execution',async()=>{
  const plan=createPlan('Test',['title','speech','normalize','video']);
  const video=plan.steps[3]!;
  expect(problem(plan.steps,3)).toBeUndefined();
  video.image=plan.steps[1]!.id;
  expect(problem(plan.steps,3)).toContain('image');
  video.image=undefined;
  expect(problem(plan.steps,3)).toContain('image');
  video.image=plan.steps[0]!.id;
  plan.steps[2]!.audio=plan.steps[2]!.id;
  const execute=vi.fn(complete);
  await expect(run(plan,0,execute)).rejects.toThrow('highlighted');
  expect(execute).not.toHaveBeenCalled();
  expect(savedPlans()).toHaveLength(0);
});

it('protects existing results against stale tab writes and invalidates just the edited suffix',async()=>{
  const plan=writePlan(createPlan('Keep',['title','tone','upscale']));
  const made=await run(plan);
  expect(workflowAssets()).toEqual(plan.steps.map(s=>s.id));
  expect(()=>writePlan({...plan,name:'Stale'})).toThrow('Another tab');
  const next=writePlan(replaceSteps(made,addStep(made.steps,'tone'),1));
  expect(workflowAssets()).toEqual([plan.steps[0]!.id]);
  expect(readPlan(plan.id)).toEqual(next);
  await expect(run(next,2)).rejects.toThrow('incomplete');
});

it('restores interrupted work after reload and keeps a durable failure for a later retry',async()=>{
  const plan=createPlan('Resume',['title','tone','upscale']);
  const failed=await run(plan,0,async (step,active,signal,report)=>{
    if(step.kind==='tone'){
      expect(readPlan(plan.id)?.results[step.id]?.state).toBe('stopped');
      throw Error('Interrupted on tone');
    }
    return complete(step,active,signal,report);
  });
  expect(Object.values(failed.results).map(r=>r.state)).toEqual(['done','failed']);
  const retry=vi.fn(complete);
  const resumed=await run(readPlan(plan.id)!,1,retry);
  expect(retry.mock.calls.map(([step])=>step.kind)).toEqual(['tone','upscale']);
  expect(Object.values(resumed.results).map(r=>r.state)).toEqual(['done','done','done']);
});

it('never commits a late reply or starts downstream work after stop',async()=>{
  const plan=createPlan('Cancel',['title','tone','upscale']);
  const job=new AbortController();
  const late=vi.fn<Execute>(async (...args)=>{
    if(args[0].kind==='tone') job.abort();
    return complete(...args);
  });
  const stopped=await run(plan,0,late,job);
  expect(late).toHaveBeenCalledTimes(2);
  expect(Object.values(stopped.results).map(r=>r.state)).toEqual(['done','stopped']);
  expect(workflowAssets()).toEqual([plan.steps[0]!.id]);
});
