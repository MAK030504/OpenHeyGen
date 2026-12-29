import { parse } from 'parse5';
import { MAX_COLORS, readable } from './styles.ts';

function https(path: string, address?: string) {
  if (!path.trim()) return '';
  try {
    const u = new URL(path, address);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch { /* Unusable relative address in a local file. */ }
  return '';
}

/** Parse as data. No inserted page, scripts, automatic requests or cookies. */
export function readBrand(html: string, address?: string, sheets: string[] = []) {
  const nodes = parse(html).childNodes.slice().reverse();
  const images = new Set<string>(), icons = new Set<string>(), logos = new Set<string>(), styles = new Set<string>();
  const css = [...sheets];
  let title = '', site = '', theme = '';
  while (nodes.length) {
    const el = nodes.pop()!;
    if (!('tagName' in el)) continue;
    const attr = (key: string) => el.attrs.find(x => x.name === key)?.value ?? '';
    const text = () => el.childNodes.map(c => 'value' in c ? c.value : '').join('');
    if (el.tagName === 'title') title ||= text();
    if (el.tagName === 'meta') {
      if (attr('name') === 'theme-color') theme = attr('content');
      if (attr('property') === 'og:site_name') site = attr('content');
    }
    if (el.tagName === 'style') css.push(text());
    if (attr('style')) css.push(attr('style'));
    if (el.tagName === 'link') {
      const href = https(attr('href'), address);
      if (href && /\bicon\b/i.test(attr('rel'))) icons.add(href);
      if (href && /\bstylesheet\b/i.test(attr('rel')) && address && new URL(href).origin === new URL(address).origin)
        styles.add(href);
    }
    if (el.tagName === 'img' || el.tagName === 'video' || el.tagName === 'source') {
      const src = https(attr('src'),address);
      if (src && !/\.(svg|ico)(?:[?#]|$)/i.test(src))
        (/logo/i.test(attr('alt') + ' ' + src) ? logos : images).add(src);
    }
    for (let i=el.childNodes.length-1; i>=0; i--) nodes.push(el.childNodes[i]!);
  }
  const raw = [theme,...css].join('\n');
  const counts = new Map<string,number>();
  for (const m of raw.matchAll(/#([a-f0-9]{6}|[a-f0-9]{3})\b|rgb\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})\s*\)/gi)) {
    const hex = m[1] ? m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]
      : m.slice(2).map(n => Math.min(255, Number(n)).toString(16).padStart(2,'0')).join('');
    const color = '#' + hex.toLowerCase();
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const colors = [...counts.keys()].sort((a,b) => counts.get(b)! - counts.get(a)!).slice(0,MAX_COLORS);
  if (colors.length === 1) colors.push(readable(colors[0]!));
  const fonts = [...new Set([...raw.matchAll(/font-family\s*:\s*["']?([a-z0-9 -]{2,50})/gi)].map(m => m[1]!.trim()))].slice(0,20);
  const picture = [...logos,...icons].find(path => !/\.(svg|ico)(?:[?#]|$)/i.test(path)) ?? '';
  return { name: (site || title).trim().slice(0,80) || 'My brand', colors, fonts, picture,
    images: [...logos,...images].filter(x => x !== picture).slice(0,12), styles:[...styles].slice(0,4) };
}
