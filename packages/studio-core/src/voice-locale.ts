/** Keep the visible spelling, compare the canonical locale. Script and region override a generic rule. */
const names = new Intl.DisplayNames('en', { type:'language', fallback:'none' });
const regionNames = new Intl.DisplayNames('en', { type:'region', fallback:'none' });
const regions = new Map<string,string>();
const aliases = new Map<string,string>([
  ['all languages',''], ['all',''], ['*',''], ['',''], ['chinese (simplified)','zh-Hans'],
  ['chinese (traditional)','zh-Hant'], ['portuguese (brazil)','pt-BR'],
  ['english (us)','en-US'], ['english (uk)','en-GB'],
  ['english (united states)','en-US'], ['english (united kingdom)','en-GB'],
]);
let populated = false;
export function voiceLocale(name = ''): string | undefined {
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
      const tag = a+b;
      const display = names.of(tag)?.toLowerCase();
      if (display && !aliases.has(display)) aliases.set(display, new Intl.Locale(tag).language);
      const region = regionNames.of(tag.toUpperCase())?.toLowerCase();
      if (region) regions.set(region,tag.toUpperCase());
    }
    populated = true;
  }
  const named = /^([^()]+?)\s*\(([^()]+)\)$/.exec(raw);
  if (named) {
    const base = voiceLocale(named[1]);
    const place = named[2]!.trim();
    const region = regions.get(place) ?? (/^[a-z]{2}$/.test(place) ? place.toUpperCase() : undefined);
    if (base && region) return new Intl.Locale(base,{region}).baseName;
  }
  return aliases.get(raw);
}
