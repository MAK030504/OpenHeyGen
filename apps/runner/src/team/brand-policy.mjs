import { createMongoAbility } from '@casl/ability';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

const id = z.string().min(1).max(200);
const font = z.strictObject({id,name:z.enum(['Arial','Georgia','Verdana','Courier New','Times New Roman','Trebuchet MS','Helvetica','system-ui'])});
const appearance = z.enum(['none','fade','rise','slide','grow']);
const kit = z.strictObject({
  id, revision:z.number().int().positive(), createdAt:z.number().nonnegative(), name:z.string().min(1).max(80),
  colors:z.array(z.string().regex(/^#[a-f0-9]{6}$/i)).min(1).max(8),
  fonts:z.strictObject({Body:font.optional(),Label:font.optional(),Title:font.optional()}),
  logoAssetId:z.null(),
  motions:z.array(z.strictObject({
    id,kind:z.enum(['Opening','Ending','Lower third']),title:z.string().max(140),subtitle:z.string().max(140),
    ms:z.number().int().min(100).max(1200),enter:appearance,exit:appearance
  })).max(500)
});
const rule = z.strictObject({
  kit:kit.nullable(), lock:z.boolean(), watermark:z.string().max(80).regex(/^[^\x00-\x1f]*$/).refine(text=>text===text.trim()),
  presenters:z.array(z.strictObject({id,name:z.string().min(1).max(200),sha256:z.string().regex(/^[a-f0-9]{64}$/)})).max(500).nullable()
}).refine(x=>!x.lock || x.kit !== null)
  .refine(x=>!x.presenters || new Set(x.presenters.map(p=>p.id)).size===x.presenters.length);
const settings = z.strictObject({
  editors:z.boolean(),workspace:rule,projects:z.record(z.uuid(),rule)
});

export function validatePolicy(policy) {
  if (policy.brand === undefined) return;
  const result = settings.safeParse(policy.brand);
  if (!result.success) throw Error('Choose a valid team kit, watermark and presenter list, then save again.');
  const {workspace,projects} = result.data;
  for (const child of Object.values(projects)) {
    if (workspace.lock && (!child.lock || !isDeepStrictEqual(workspace.kit,child.kit)))
      throw Error('A project must keep the kit required by the team.');
    if (workspace.watermark && child.watermark !== workspace.watermark)
      throw Error('A project must keep the team watermark.');
    if (workspace.presenters && (!child.presenters || child.presenters.some(x=>!workspace.presenters.some(p=>p.id===x.id && p.sha256===x.sha256))))
      throw Error('A project can only approve team presenters.');
  }
}

function sameStyle(snapshot,required) {
  if (!snapshot || !isDeepStrictEqual(snapshot.colors,required.colors) || snapshot.revision !== required.revision ||
      snapshot.name !== required.name || !isDeepStrictEqual(snapshot.motions,required.motions)) return false;
  return ['Body','Label','Title'].every(role=>{
    const face = snapshot.fonts?.[role];
    return face?.data === undefined && face?.name === required.fonts[role]?.name;
  });
}

/** Called inside the same transaction as the team save, after membership and editing rights are read. */
export function enforceBrand({projectId,project,policy,role,previous,avatars=[],assets=[]}) {
  if (!policy.brand) return;
  const rules = policy.brand;
  const applied = rules.projects[projectId] ?? rules.workspace;
  const ability = createMongoAbility([
    ...(['admin','owner'].includes(role) ? [{action:'manage',subject:'all'}] : []),
    ...(role === 'editor' && rules.editors ? [{action:'choose',subject:'Kit'}] : [])
  ]);
  if (applied.lock || !ability.can('choose','Kit')) {
    const required = applied.kit;
    if (required && (project.brandKitId !== required.id || project.brandVersion !== required.revision || !sameStyle(project.brandSnapshot,required)))
      throw Error('Apply the required team kit in Studio before sharing this project.');
    if (!required && (project.brandKitId || project.brandSnapshot) &&
      (previous?.brandKitId !== project.brandKitId || !isDeepStrictEqual(previous?.brandSnapshot,project.brandSnapshot)))
      throw Error('Only a team administrator can attach a brand system.');
  }
  if (applied.watermark && project.brandWatermark !== applied.watermark)
    throw Error('Apply the team watermark in Studio before saving.');
  if (!applied.presenters) return;
  const people = new Map(avatars.map(a=>[a.id,a]));
  const media = new Map(assets.map(a=>[a.id,a]));
  if (people.size !== avatars.length || media.size !== assets.length) throw Error('Choose distinct presenters and files.');
  for (const key of new Set(project.scenes.map(s=>s.avatarId).filter(x=>x!=null))) {
    const approval = applied.presenters.find(p=>p.id===key);
    const photo = media.get(people.get(key)?.photoAssetId);
    if (!approval || !photo || photo.kind!=='image' || typeof photo.data!=='string' ||
        createHash('sha256').update(photo.data,'base64').digest('hex') !== approval.sha256)
      throw Error('Use an approved presenter in each scene or ask your team administrator to approve the new portrait.');
  }
}
