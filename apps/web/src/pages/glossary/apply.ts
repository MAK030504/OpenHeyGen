import type { Term } from './terms.ts';

// One pass keeps replacements from being reinterpreted as other terms.
function replacer(terms: Term[], resolve: (term: Term) => string | undefined) {
  const table = new Map<string, string>();
  for (const term of terms) {
    const value = resolve(term);
    if (value) table.set(term.text.toLowerCase(), value);
  }
  if (!table.size) return (text: string) => text;
  const list = [...table.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const rx = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${list.join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
  return (text: string) => text.replace(rx, (s) => table.get(s.toLowerCase()) ?? s);
}
export function pronunciations(terms: Term[], language?: string) {
  return replacer(terms, (t) => (t.say.find((r) => r.language === language) ?? t.say.find((r) => !r.language))?.text);
}

export function protectTranslation(terms: Term[], language: string, texts: string[]) {
  const tokens = new Map<string, string>();
  const prefix = 'OVG' + crypto.randomUUID().slice(0, 8) + 'T';
  const replace = replacer(terms, (t) => {
    const value = t.keep ? t.text : t.translate.find((r) => r.language === language)?.text;
    if (!value) return;
    const code = prefix + tokens.size + 'X';
    tokens.set(code, value);
    return code;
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
