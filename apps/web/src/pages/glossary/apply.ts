import { localeKey, ruleFor } from './locale.ts';
import { spokenRule } from './pronunciation.ts';
import type { Term } from './terms.ts';

// One pass keeps replacements from being reinterpreted as other terms.
type Replacement = string | ((original:string)=>string);
function replacer(terms: Term[], resolve: (term: Term) => Replacement | undefined) {
  const table = new Map<string, Replacement>();
  for (const term of terms) {
    const value = resolve(term);
    if (value) table.set(term.text.toLowerCase(), value);
  }
  if (!table.size) return (text: string) => text;
  const list = [...table.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const rx = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])(?:${list.join('|')})(?![\\p{L}\\p{M}\\p{N}_])`, 'giu');
  return (text: string) => text.replace(rx, (s) => {
    const value = table.get(s.toLowerCase());
    return typeof value === 'function' ? value(s) : value ?? s;
  });
}
export function pronunciations(terms: Term[], language?: string, provider?:string) {
  const requested = provider === 'browser-voice' && (!language || localeKey(language)==='en') ? 'en-US' : language;
  return replacer(terms, (t) => {
    const rule = ruleFor(t.say, requested);
    return rule ? spokenRule(rule, provider) : undefined;
  });
}

export function protectTranslation(terms: Term[], language: string, texts: string[]) {
  const tokens = new Map<string, string>();
  const prefix = 'OVG' + crypto.randomUUID().slice(0, 8) + 'T';
  const replace = replacer(terms, (t) => {
    const value = t.keep ? t.text : ruleFor(t.translate, language)?.text;
    if (!value) return;
    return (original:string) => {
      const code = prefix + tokens.size + 'X';
      tokens.set(code, t.keep ? original : value);
      return code;
    };
  });
  const pattern = new RegExp(prefix + '[0-9]+X', 'g');
  const inputs = texts.map(replace);
  function restore(text: string, index: number) {
    const expected = (inputs[index]?.match(pattern) ?? []).sort();
    const received = (text.match(pattern) ?? []).sort();
    if (expected.join() !== received.join())
      throw Error('The translator changed a protected glossary term. Retry or check your translation source.');
    return text.replace(pattern, (s) => tokens.get(s)!);
  }
  return { inputs, restore };
}
