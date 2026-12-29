import { voiceLocale as locale } from '@openheygen/studio-core';
export { locale };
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
    return (chosen.region ? options.get(base+'-'+chosen.region) : undefined) ?? options.get(base+'-'+script)
      ?? options.get(base) ?? options.get('');
  }
  return options.get('');
}
