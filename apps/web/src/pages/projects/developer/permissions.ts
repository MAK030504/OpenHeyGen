import type {Asset,Project} from '@openheygen/contracts';
import type {StudioStore} from '@openheygen/studio-core';
import {brandRule, checkPresenters, policyIssue} from '../../brand/policy.ts';
import {currentTeam} from '../../team/client.ts';

export async function checkBrand(store:StudioStore,project:Project) {
  const rule=brandRule(currentTeam(),project.id);
  const issue=policyIssue(project,rule);
  if(issue)throw Error(issue);
  if(!rule.presenters)return;
  const ids=new Set(project.scenes.map(s=>s.avatarId));
  const people=(await store.avatars.list()).filter(a=>ids.has(a.id));
  const assets=new Map<string,Asset>();
  for(const person of people){
    const photo=await store.assets.get(person.photoAssetId);
    if(photo)assets.set(photo.id,photo);
  }
  await checkPresenters(project,rule,people,assets);
}
