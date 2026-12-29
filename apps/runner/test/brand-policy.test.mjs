import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { enforceBrand, validatePolicy } from '../src/team/brand-policy.mjs';

const projectId = randomUUID();
const kit = {id:'brand',name:'Maps',createdAt:1,revision:7,colors:['#ffffff'],logoAssetId:null,fonts:{},motions:[]};
const photo = Buffer.from('approved portrait');
const presenters = [{id:'a',name:'Guide',sha256:createHash('sha256').update(photo).digest('hex')}];
const workspace = {kit,lock:true,watermark:'Maps',presenters};
const policy = {brand:{workspace,projects:{},editors:false}};
const project = {brandKitId:kit.id,brandVersion:kit.revision,brandSnapshot:{...kit,id:'pinned'},brandWatermark:'Maps',scenes:[{avatarId:'a'}]};
const save = {policy,project,projectId,role:'editor',avatars:[{id:'a',photoAssetId:'p'}],assets:[{id:'p',kind:'image',data:photo.toString('base64')}]};

test('checks actual kit colors, motion, fonts, baked mark and approved portrait before storing',()=>{
  validatePolicy(policy);
  enforceBrand(save);
  for (const patch of [{brandKitId:'another'},{brandVersion:2},{brandWatermark:''},
      {brandSnapshot:{...kit,colors:['#123456']}},{brandSnapshot:{...kit,fonts:{Body:{name:'Verdana'}}}},
      {scenes:[{avatarId:'other'}]}]) {
    assert.throws(()=>enforceBrand({...save,project:{...project,...patch}}));
  }
  assert.throws(()=>enforceBrand({...save,assets:[{...save.assets[0],data:'b3RoZXI='}]}),/approved presenter/);
});

test('project settings can narrow team rules but cannot remove them',()=>{
  const override = child=>({brand:{...policy.brand,projects:{[projectId]:{...workspace,...child}}}});
  for (const patch of [{lock:false},{watermark:''},{presenters:null},{kit:null}]) assert.throws(()=>validatePolicy(override(patch)));
  validatePolicy(override({presenters:[]}));
  assert.throws(()=>enforceBrand({...save,policy:override({presenters:[]})}),/approved presenter/);
  enforceBrand({...save,role:'admin',policy:override({presenters:[]}),project:{...project,scenes:[{avatarId:null}]}});
});

test('only members with kit rights can attach another kit even when no default is set',()=>{
  const open = {brand:{...policy.brand,workspace:{...workspace,lock:false,kit:null}}};
  assert.throws(()=>enforceBrand({...save,policy:open}),/administrator/);
  enforceBrand({...save,policy:open,role:'owner'});
  enforceBrand({...save,policy:{brand:{...open.brand,editors:true}}});
});
