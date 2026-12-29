/** Words with a fixed way to say, translate or keep them. Saved in this browser, moved around as a file. */
import { localeKey } from './locale.ts';
import { phonemes } from './pronunciation.ts';
import { items, key, line, localValue, when } from '../common/local.ts';

/** How to say or translate a term. An empty language means every language. */
export interface Entry { id: string; language: string; text: string; ipa?: string; recording?: string; /** Keep the original for this locale. */ keep?: boolean }
export interface Term { id: string; text: string; /** Stays as it is in every language. */ keep: boolean; say: Entry[]; translate: Entry[]; createdAt: number; /** Only present during spreadsheet review. */ sourceRow?: number }
export type Rule = 'say' | 'translate' | 'keep';
export const TERM_LIMIT = { count: 2000, entries: 50, text: 120, entry: 300, language: 60 } as const;

export function audioData(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 180000 || !/^data:audio\/wav;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const data = value.slice(value.indexOf(',')+1);
  if (data.length<64 || data.length%4) return false;
  const bytes = Uint8Array.from(atob(data.slice(0,60)),c=>c.charCodeAt(0));
  const header = new DataView(bytes.buffer);
  const length = data.length*3/4 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
  return header.getUint32(8)===0x57415645 && header.getUint32(12)===0x666d7420 &&
    header.getUint16(20,true)===1 && header.getUint16(22,true)===1 &&
    header.getUint32(24,true)===16000 && header.getUint16(34,true)===16 &&
    header.getUint32(36)===0x64617461 && header.getUint32(40,true)===length-44 && length<=131244;
}

function readEntries(raw: unknown, say = false): Entry[] {
  const seen = new Set<string>(); const out: Entry[] = [];
  for (const e of items(raw)) {
    const id = key(e.id); const text = line(e.text, TERM_LIMIT.entry);
    if (!id || !text || seen.has(id) || out.length >= TERM_LIMIT.entries) continue;
    const ipa = say && line(e.ipa, 80);
    seen.add(id); out.push({ id, language: line(e.language, TERM_LIMIT.language), text,
      ...(!say && e.keep === true ? { keep:true } : {}),
      ...(say && audioData(e.recording) ? { recording:e.recording } : ipa && phonemes(ipa) ? { ipa } : {}) });
  }
  return out;
}
const same = (text: string) => text.normalize('NFC').toLowerCase();
export function readTerms(raw: unknown): Term[] {
  const ids = new Set<string>(); const names = new Set<string>(); const out: Term[] = [];
  for (const t of items(raw)) {
    const id = key(t.id); const text = line(t.text, TERM_LIMIT.text);
    if (!id || !text || ids.has(id) || names.has(same(text)) || out.length >= TERM_LIMIT.count) continue;
    ids.add(id); names.add(same(text));
    out.push({ id, text, keep: t.keep === true, say: readEntries(t.say,true), translate: readEntries(t.translate), createdAt: when(t.createdAt) });
  }
  return out;
}
export const termStore = localValue('ov.glossary', readTerms);

export function newTerm(terms: Term[], name: string, keep: boolean): Term {
  const text = line(name, TERM_LIMIT.text);
  if (!text) throw new Error('Write the term first.');
  if (terms.some((t) => same(t.text) === same(text))) throw new Error(`"${text}" is already in the glossary.`);
  if (terms.length >= TERM_LIMIT.count) throw new Error(`There is room for ${TERM_LIMIT.count} terms. Delete some you no longer need.`);
  return { id: crypto.randomUUID(), text, keep, say: [], translate: [], createdAt: Date.now() };
}
export const ruleOf = (t: Term, rule: Rule): boolean => rule === 'keep' ? t.keep || t.translate.some(e=>e.keep) :
  rule === 'translate' ? t.translate.some(e=>!e.keep) : t.say.length > 0;
export function languagesOf(terms:Term[]):string[] {
  const languages = new Map<string,string>();
  for (const term of terms) for (const e of [...term.say,...term.translate]) {
    const code = localeKey(e.language);
    if (code && !languages.has(code)) languages.set(code,e.language);
  }
  return [...languages.values()].sort((a,b)=>a.localeCompare(b));
}
export interface TermFilter { query: string; rule: Rule | ''; language: string }
export function filterTerms(terms: Term[], { query, rule, language }: TermFilter): Term[] {
  const q = same(query.trim());
  const code = localeKey(language);
  return terms.filter(t=>{
    if (q && ![t.text,...t.say.map(e=>e.text),...t.translate.map(e=>e.text)].some(x=>same(x).includes(q))) return false;
    if (!code) return !rule || ruleOf(t,rule);
    const matches = (e:Entry) => localeKey(e.language)===code;
    return ((!rule || rule==='say') && t.say.some(matches)) ||
      (rule!=='say' && t.translate.some(e=>matches(e) && (!rule || (rule==='keep')===!!e.keep)));
  });
}
/** Terms under their first letter. Anything that is not a letter goes under #. */
export function byLetter(terms: Term[]): Array<{ letter: string; terms: Term[] }> {
  const groups = new Map<string, Term[]>();
  for (const t of [...terms].sort((a, b) => a.text.localeCompare(b.text, undefined, { numeric: true }))) {
    const first = [...t.text.normalize('NFD')][0] ?? ''; const letter = /\p{L}/u.test(first) ? first.toLocaleUpperCase() : '#';
    groups.set(letter, [...groups.get(letter) ?? [], t]);
  }
  return [...groups].map(([letter, list]) => ({ letter, terms: list }));
}

const FORMAT = 'talking-video-glossary'; const VERSION = 1;
export const MAX_GLOSSARY_BYTES = 5 * 1024 * 1024;
export const exportTerms = (terms: Term[]): Blob => new Blob([JSON.stringify({ format: FORMAT, version: VERSION, terms: terms.map(({ text, keep, say, translate }) => ({ text, keep, say: say.map(({ language, text: s, ipa, recording }) => ({ language, text: s, ipa, recording })), translate: translate.map(({ language, text: s, keep }) => ({ language, text: s, keep })) })) }, null, 2)], { type: 'application/json' });
/** Everything gets a new id, so a file can add terms but never replace one that is here. */
export function parseTerms(text: string, preserveRows = false): Term[] {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { raw = null; }
  const root = items([raw])[0];
  if (root?.format !== FORMAT) throw new Error('This is not a glossary file. Choose a .json file exported from the glossary.');
  if (typeof root.version === 'number' && root.version > VERSION) throw new Error('This file was made by a newer version of the app. Reload the page to update, then try again.');
  if (root.version !== VERSION || !Array.isArray(root.terms)) throw new Error('This glossary file is damaged. Export it again.');
  if (root.terms.length > TERM_LIMIT.count) throw new Error(`This file has more than ${TERM_LIMIT.count} terms, which is the limit.`);
  const fresh = (v: unknown) => items(v).slice(0, TERM_LIMIT.entries).map((e) => ({ language: e.language, text: e.text, keep: e.keep, ipa: e.ipa, recording: e.recording, id: crypto.randomUUID() }));
  const rows = items(root.terms).map((t) => ({ text: t.text, keep: t.keep, say: fresh(t.say), translate: fresh(t.translate), id: crypto.randomUUID(), createdAt: Date.now() }));
  if (rows.some(row=>row.say.some(r=>r.recording!==undefined && !audioData(r.recording))))
    throw Error('A recording in the backup is damaged. Export the glossary again or import a spreadsheet of the written rules.');
  const terms = preserveRows ? rows.flatMap(row=>readTerms([row])) : readTerms(rows);
  if (!terms.length) throw new Error('There are no terms in this file.');
  return terms;
}
export interface Merge {
  terms: Term[]; added:number; updated:number; skipped:number; addedRules:number; skippedRules:number; conflicts:string[];
}
/** Fill gaps by locale. Never replace an existing rule or silently suppress an existing translation. */
export function mergeTerms(terms: Term[], incoming: Term[]): Merge {
  const merged = new Map(terms.map(t => [same(t.text), t]));
  const originals = new Map(merged);
  const seen = new Set<string>();
  const conflicts:string[] = [];
  let addedRules=0, skippedRules=0;
  for (const {sourceRow,...item} of incoming) {
    const at = sourceRow ? 'Row '+sourceRow+' · ' : '';
    const name = same(item.text);
    seen.add(name);
    if (!merged.has(name) && merged.size >= TERM_LIMIT.count) throw new Error(`There is room for ${TERM_LIMIT.count} terms, and this file would go over it.`);
    const before = merged.get(name) ?? {...item,keep:false,say:[],translate:[]};
    const next = {...before};
    if (item.keep) {
      if (before.keep) {
        // A spreadsheet repeats this flag on every paused translation.
        if (!sourceRow || !item.translate.length) skippedRules++;
      }
      else if (before.translate.length) {
        conflicts.push(at+before.text+' already has translation rules. The keep rule was skipped.');
        skippedRules++;
      } else { next.keep=true; addedRules++; }
    }
    for (const kind of ['say','translate'] as const) for (const rule of item[kind]) {
      if (kind==='translate' && next.keep && !item.keep && !rule.keep) {
        conflicts.push(at+before.text+' stays unchanged in every language. Its translation was skipped.');
        skippedRules++;
        continue;
      }
      const existing = next[kind].find(r => localeKey(r.language) === localeKey(rule.language));
      if (existing) {
        skippedRules++;
        if (!!existing.keep !== !!rule.keep || existing.text !== rule.text || existing.ipa !== rule.ipa || existing.recording !== rule.recording)
          conflicts.push(at+`${before.text} already has a ${kind==='say'?'pronunciation':'translation rule'} for ${rule.language || 'all languages'}. Kept the current rule.`);
        continue;
      }
      if (next[kind].length >= TERM_LIMIT.entries) throw Error(at+before.text+' has too many rules. Keep up to 50 of each kind.');
      next[kind] = [...next[kind],rule];
      addedRules++;
    }
    if (!merged.has(name) || before.keep !== next.keep || before.say !== next.say || before.translate !== next.translate)
      merged.set(name,next);
  }
  const added = merged.size - originals.size;
  const updated = [...originals].filter(([name,term])=>merged.get(name)!==term).length;
  return { terms:[...merged.values()], added, updated, skipped:seen.size-added-updated, addedRules, skippedRules, conflicts };
}
