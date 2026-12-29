/** Keep the visible spelling, compare the canonical locale. Script and region override a generic rule. */
const names = new Intl.DisplayNames('en', { type:'language', fallback:'none' });
const aliases = new Map<string,string>([
  ['all languages',''], ['all',''], ['*',''], ['',''], ['chinese (simplified)','zh-Hans'],
  ['chinese (traditional)','zh-Hant'], ['portuguese (brazil)','pt-BR'],
  ['english (us)','en-US'], ['english (uk)','en-GB'],
  ['english (united states)','en-US'], ['english (united kingdom)','en-GB'],
]);
let populated = false;
export function locale(name = ''): string | undefined {
  const raw = name.trim().toLowerCase();
  if (aliases.has(raw)) return aliases.get(raw);
  if (/^[a-z]{2,3}(?:[-_][a-z]{4})?(?:[-_](?:[a-z]{2}|\d{3}))?$/.test(raw)) {
    try {
      const value = new Intl.Locale(raw.replaceAll('_','-'));
      if (names.of(value.language)) return value.baseName;
    } catch { return; }
  }
  if (!populated) {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    for (const a of letters) for (const b of letters) {
      const display = names.of(a+b)?.toLowerCase();
      if (display) aliases.set(display, new Intl.Locale(a+b).language);
    }
    populated = true;
  }
  return aliases.get(raw);
}
export const localeKey = (name = '') => locale(name) ?? name.trim().toLowerCase();
export function ruleFor<T extends {language:string}>(rules:T[], language = '') {
  if (!rules.length) return;
  const key = localeKey(language);
  const options = new Map<string,T>();
  for (const rule of rules) {
    const name = localeKey(rule.language);
    if (!options.has(name)) options.set(name,rule);
  }
  if (options.has(key)) return options.get(key);
  if (key.includes('-') && locale(language)) {
    const chosen = new Intl.Locale(key);
    const { language:base, script } = chosen.maximize();
    return options.get(base+'-'+script) ?? (chosen.region ? options.get(base+'-'+chosen.region) : undefined)
      ?? options.get(base) ?? options.get('');
  }
  return options.get('');
}
