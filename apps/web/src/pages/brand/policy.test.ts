// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { createProject } from '@openheygen/studio-core';
import { saveLease, type Team } from '../team/client.ts';
import { applyRule, brandRights, brandRule, initial, policyIssue, sharedStyle } from './policy.ts';
import { newKit, pinBrand } from './kits.ts';

test('defaults keep an explicit kit until its team requires a different one',()=>{
  const kit = newKit('Launch',['#fedcba']);
  const setting = {...initial,kit:sharedStyle(kit),watermark:'Guide'};
  const draft = pinBrand(createProject(),newKit('Mine',['#112233']));
  expect(applyRule(draft,setting).brandKitId).toBe(draft.brandKitId);
  const locked = {...setting,lock:true};
  const pinned = applyRule(draft,locked);
  expect(pinned).toMatchObject({brandKitId:kit.id,brandVersion:1,brandWatermark:'Guide'});
  expect(policyIssue(pinned,locked)).toBe('');
  expect(policyIssue({...pinned,brandVersion:2},locked)).toContain('team kit');
  expect(policyIssue({...pinned,brandWatermark:''},locked)).toContain('watermark');
  expect(policyIssue({...pinned,scenes:[{...pinned.scenes[0]!,avatarId:'other'}]}, {...locked,presenters:[]})).toContain('approved presenter');
});

test('an active team draft resolves a project rule and does not grant a guest kit access',()=>{
  const projectId=crypto.randomUUID();
  saveLease({local:'draft',teamId:'a',userId:'u',projectId,revision:1,token:'',avatars:{}});
  const team:Team = {id:'a',name:'Studio',role:'guest',policy:{brand:{
    workspace:initial,editors:true,projects:{[projectId]:{...initial,watermark:'Studio'}}
  }}};
  expect(brandRights(team).can('choose','Kit')).toBe(false);
  expect(brandRule(team,'draft')).toMatchObject({lock:true,watermark:'Studio'});
  expect(brandRule({...team,id:'b'},'draft').watermark).toBe('');
  expect(brandRights({...team,role:'editor'}).can('choose','Kit')).toBe(true);
  expect(brandRights({...team,role:'editor'}).can('manage','all')).toBe(false);
});

test('policy shares built-in fonts, palette and motion without exposing private files or edit history',()=>{
  const kit={...newKit('Launch',['#fedcba']),logoAssetId:'logo',assetIds:['secret'],fonts:{
    Title:{id:'a',name:'Georgia'},Body:{id:'b',name:'secret',file:new Blob(['secret'])}
  }};
  const shared=sharedStyle(kit);
  expect(shared.fonts?.Title?.name).toBe('Georgia');
  expect(shared.logoAssetId).toBeNull();
  expect(JSON.stringify(shared)).not.toContain('secret');
});
