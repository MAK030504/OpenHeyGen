import { useSyncExternalStore } from 'react';

export type Role = 'owner' | 'admin' | 'editor' | 'guest';
export interface Team { id:string; name:string; role:Role; policy:Record<string, unknown> }
export interface Account {
  user: {id:string; name:string; email:string; privateEmail:boolean; notify:boolean};
  teams:Team[];
  active:string|null;
  history:Activity[];
}
export interface Activity { at:number; action:string; name:string }
export interface Participant { id:string; name:string; email?:string; role:Role; userId:string }
export interface SharedProject {
  id:string; title:string; folder:string; revision:number; moderation:string|null;
  appeal:string|null; editor:string|null; request:string|null; scene:number; updated:number;
}
export interface Board {
  team:Team;
  me:string;
  days:number;
  members:Participant[];
  folders:{id:string;name:string;restricted:boolean;members:string[]}[];
  projects:SharedProject[];
  invitations:{id:string;email:string;role:Role;expiresAt:number}[];
  notices:{id:number;project:string;message:string;at:number;seen:boolean}[];
  history:Activity[];
}
export interface Note { id:number; parent:number|null; scene:number; text:string; author:string; at:number; resolved:boolean }
export interface Lease { local:string; teamId:string; projectId:string; revision:number; token:string; userId:string; avatars:Record<string,string>; kit?:{local:string;shared:string} }
export const setupHelp = 'Open the address your team shared, or start a private workspace under Advanced.';
export class TeamError extends Error {
  constructor(readonly status:number, message:string) { super(message); }
}

// Only a team-enabled copy of the application may receive credentials, documents or sessions.
async function post<T>(path:string, data:unknown, signal?:AbortSignal):Promise<T> {
  const result = await fetch(path, {
    method:'POST', body:JSON.stringify(data), headers:{'Content-Type':'application/json'},
    mode:'same-origin', credentials:'same-origin', redirect:'error', referrerPolicy:'same-origin', cache:'no-store',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90_000)]) : AbortSignal.timeout(90_000),
  }).catch(() => { throw new TeamError(0,'The team service did not respond. Check your connection and try again.'); });
  if (result.status===413) throw new TeamError(413,'This upload is too large. Reduce the media size or share fewer scenes.');
  if (!result.headers.get('content-type')?.includes('application/json')) throw new TeamError(404,setupHelp);
  const value = await result.json();
  if (!result.ok) {
    if (result.status===401 && path.startsWith('/team/')) select(null);
    throw new TeamError(result.status, value?.message || 'This request could not be completed. Try again.');
  }
  return value;
}
export function request<T = void>(action:string,data:unknown = {},signal?:AbortSignal) { return post<T>('/team/' + action,data,signal); }
export function auth(action:'sign-in/email'|'sign-up/email'|'sign-out'|'change-password'|'revoke-other-sessions', data:unknown = {}) {
  return post('/api/auth/' + action,data);
}

const key = 'ov.team.active';
const leaseKey = 'ov.team.drafts';
function read<T>(key:string,fallback:T):T {
  try { return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? fallback; } catch { return fallback; }
}
const listeners = new Set<() => void>();
const subscribe = (onChange:()=>void) => { listeners.add(onChange); return () => { listeners.delete(onChange); }; };
let selected = read<Team|null>(key,null);
export const currentTeam = () => selected;
export function useTeam() { return useSyncExternalStore(subscribe,currentTeam); }
function select(team:Team|null) {
  selected = team;
  if (team) sessionStorage.setItem(key,JSON.stringify(team)); else sessionStorage.removeItem(key);
  for (const notify of listeners) notify();
}

export async function account(signal?:AbortSignal) {
  if (!/(?:^|; )ov-team=1/.test(document.cookie)) throw new TeamError(404,setupHelp);
  const result = await request<Account|null>('account',{},signal);
  if (!signal?.aborted) select(result?.teams.find(t => t.id === result.active) ?? null);
  return result;
}
export async function switchTeam(teamId:string|null) {
  select(await request<Team|null>('select',{teamId}));
}
export async function board(teamId:string,signal?:AbortSignal) {
  const value = await request<Board>('board',{teamId},signal);
  if (!signal?.aborted && currentTeam()?.id === teamId) select(value.team);
  return value;
}
export async function savePolicy(teamId:string,policy:Record<string,unknown>) {
  const team = await request<Team>('policy',{teamId,policy});
  if (currentTeam()?.id === teamId) select(team);
}
export async function signOut() {
  await auth('sign-out');
  select(null);
  sessionStorage.removeItem(leaseKey);
}
const leases = () => read<Record<string,Lease>>(leaseKey,{});
export function saveLease(lease:Lease) {
  sessionStorage.setItem(leaseKey,JSON.stringify({...leases(),[lease.local]:lease}));
}
export function clearLease(local:string) {
  const drafts = leases();
  delete drafts[local];
  sessionStorage.setItem(leaseKey,JSON.stringify(drafts));
}
export const draftLease = (localId:string) => leases()[localId];
export const teamLease = (teamId:string,projectId:string,userId:string) =>
  Object.values(leases()).findLast(x=>x.teamId===teamId && x.projectId===projectId && x.userId===userId);
export const sharedProjectId = (localId:string) => draftLease(localId)?.projectId;
export const sharedAvatarId = (localId:string) => Object.values(leases()).find(x=>x.teamId===currentTeam()?.id && x.avatars[localId])?.avatars[localId];
