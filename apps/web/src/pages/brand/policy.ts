import { createMongoAbility } from '@casl/ability';
import type { Asset, Avatar, BrandEdition, BrandKit, Project } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';
import { currentTeam, draftLease, sharedAvatarId, type Team } from '../team/client.ts';
import { pinBrand } from './kits.ts';

export interface ApprovedPresenter {id:string;name:string;sha256:string}
export interface BrandRule {
  kit:BrandEdition | null;
  lock:boolean;
  watermark:string;
  /** An empty list permits only scenes with no presenter. Null leaves the selection open. */
  presenters:ApprovedPresenter[] | null;
}
export interface BrandRules { editors:boolean; workspace:BrandRule; projects:Record<string,BrandRule> }
export const initial:BrandRule = {kit:null,lock:false,watermark:'',presenters:null};
export function settings(team:Team | null):BrandRules {
  return team?.policy.brand as BrandRules | undefined ?? {editors:true,workspace:initial,projects:{}};
}
export function brandRights(team:Team | null) {
  const rules = settings(team);
  return createMongoAbility([
    ...(!team || team.role==='owner' || team.role==='admin' ? [{action:'manage',subject:'all'}] : []),
    ...(team?.role==='editor' && rules.editors ? [{action:'choose',subject:'Kit'}] : [])
  ]);
}

export function brandRule(team:Team|null, projectId:string) {
  const rules = settings(team);
  const lease = draftLease(projectId);
  const rule = team && lease?.teamId === team.id ? rules.projects[lease.projectId] ?? rules.workspace : rules.workspace;
  return {...rule,lock:rule.lock || !brandRights(team).can('choose','Kit')};
}

/** Keep per-project restrictions when the team changes its shared defaults. */
export function updateWorkspace(previous:BrandRules, workspace:BrandRule, editors:boolean):BrandRules {
  const projects:BrandRules['projects'] = {};
  for (const [id,child] of Object.entries(previous.projects)) {
    const next = {...child};
    const old = previous.workspace;
    if (workspace.lock || child.lock === old.lock && JSON.stringify(child.kit) === JSON.stringify(old.kit)) {
      next.kit = workspace.kit;
      next.lock = workspace.lock;
    }
    if (workspace.watermark || child.watermark === old.watermark) next.watermark = workspace.watermark;
    if (JSON.stringify(child.presenters) === JSON.stringify(old.presenters)) next.presenters = workspace.presenters;
    else if (workspace.presenters) {
      const allowed = workspace.presenters;
      next.presenters = child.presenters?.filter(p=>allowed.some(a=>a.id===p.id && a.sha256===p.sha256)) ?? allowed;
    }
    projects[id] = next;
  }
  return {workspace,projects,editors};
}

export function sharedStyle(kit:BrandKit):BrandEdition {
  // A policy shares style settings, never a person's uploaded files or fonts.
  const fonts = Object.fromEntries(Object.entries(kit.fonts ?? {}).filter(([,face])=>face && !face.file));
  return {id:kit.id, name:kit.name, colors:kit.colors, createdAt:kit.createdAt, revision:kit.revision ?? 1,
    logoAssetId:null, motions:kit.motions ?? [], fonts};
}

export function applyRule(project:Project, rule:BrandRule, force=false) {
  const useDefault = force || rule.lock || !project.brandKitId;
  const branded = useDefault && (rule.kit || rule.lock) ? pinBrand(project,rule.kit) : project;
  return rule.watermark || force ? {...branded,brandWatermark:rule.watermark || undefined} : branded;
}

export async function startBrand(store:StudioStore, project:Project) {
  const team = currentTeam();
  const rule = brandRule(team,project.id);
  if (!team && !project.brandKitId && typeof localStorage !== 'undefined') {
    const key = localStorage.getItem('ov.brand.default');
    if (key) {
      const kit = await store.brandKits.get(key);
      if (kit) return pinBrand(project,kit);
    }
  }
  const initial = applyRule(project,rule);
  if (initial.brandKitId && !initial.brandSnapshot) {
    const kit = await store.brandKits.get(initial.brandKitId);
    if (kit) return pinBrand(initial,kit);
  }
  return initial;
}

export function presenterAllowed(id:string, rule:BrandRule) {
  if (!rule.presenters) return true;
  const shared = sharedAvatarId(id) ?? id;
  return rule.presenters.some(p=>p.id===shared);
}

async function fingerprint(photo:Asset | undefined) {
  if (photo?.kind!=='image') throw Error('Restore this presenter’s portrait before using it.');
  const hash = await crypto.subtle.digest('SHA-256',await photo.blob.arrayBuffer());
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function approval(store:StudioStore,avatar:Avatar):Promise<ApprovedPresenter> {
  return {id:sharedAvatarId(avatar.id) ?? avatar.id,name:avatar.name,sha256:await fingerprint(await store.assets.get(avatar.photoAssetId))};
}

export async function checkPresenters(project:Project, rule:BrandRule, avatars:Avatar[], assets:Map<string,Asset>) {
  if (!rule.presenters) return;
  const checked = new Set<string>();
  for (const [index,scene] of project.scenes.entries()) {
    const id = scene.avatarId;
    if (!id || checked.has(id)) continue;
    const person = avatars.find(a=>a.id===id);
    const shared = sharedAvatarId(id) ?? id;
    const approved = rule.presenters.find(p=>p.id===shared);
    if (!person || !approved || approved.sha256 !== await fingerprint(assets.get(person.photoAssetId)))
      throw Error('Choose an approved portrait in scene ' + (index+1) + ' or ask an administrator to approve the new photo in Brand Systems.');
    checked.add(id);
  }
}

function matchesStyle(snapshot:BrandEdition, kit:BrandEdition) {
  if (snapshot.revision !== kit.revision || snapshot.name !== kit.name ||
      JSON.stringify(snapshot.colors)!==JSON.stringify(kit.colors)) return false;
  const motions = (s:BrandEdition) => s.motions?.map(m=>[m.id,m.title,m.subtitle,m.kind,m.enter,m.exit,m.ms]);
  if (JSON.stringify(motions(snapshot))!==JSON.stringify(motions(kit))) return false;
  return (['Body','Title','Label'] as const).every(role=>
    !snapshot.fonts?.[role]?.file && snapshot.fonts?.[role]?.name===kit.fonts?.[role]?.name);
}

export function policyIssue(project:Project,rule:BrandRule) {
  if (rule.watermark && project.brandWatermark!==rule.watermark) return 'Apply the team watermark in Brand before rendering.';
  if (rule.lock && (project.brandKitId !== (rule.kit?.id ?? null) || rule.kit && (
    project.brandVersion!==rule.kit.revision || !project.brandSnapshot ||
    !matchesStyle(project.brandSnapshot,rule.kit))))
    return 'Apply the current team kit in Brand before rendering.';
  const at = project.scenes.findIndex(s=>s.avatarId && !presenterAllowed(s.avatarId,rule));
  if (at !== -1) return 'Choose an approved presenter in scene ' + (at+1) + ' or ask your team administrator for access.';
  return '';
}
