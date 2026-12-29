import style from './vendor/mecard/card.css?raw';
import behaviour from './vendor/mecard/card.js?raw';
import contact from './vendor/mecard/vcard.js?raw';
import notice from './vendor/mecard/LICENSE?raw';
import search from 'minisearch?raw';
import searchNotice from './vendor/minisearch.LICENSE.txt?raw';
export { default as MiniSearch } from 'minisearch';

// The standalone file uses a single classic script. Adapt only the module
// boundaries and Node's UTF-8 byte count. All profile fields arrive as data.
const vcard = contact.replace(/^export /gm, '').replace('Buffer.byteLength(ch)', 'new TextEncoder().encode(ch).length');
const card = behaviour.replace('const dots =', 'if (!layers.length) return; const dots =')
  .replace('matchMedia(', 'window.matchMedia?.(')
  .replace('console.error(err)', "get('share-note').textContent = 'Sharing failed. Copy the page address instead.'");
const searchEngine = search.replace(/^export \{ MiniSearch as default \};.*$/m, '').replace(/^\/\/# sourceMappingURL=.*$/m, '');

export const portableStyles = `<style>
  ${style}
  :root {--page:#101015;--light:#252638;--text:#fff;--text-rgb:255,255,255;
    --accent:#a8dbff;--accent-rgb:95,188,255;--pop-rgb:103,121,254}
  .card {margin:auto;color:var(--text);overflow-wrap:anywhere;font:16px/1.4 system-ui}
  .card[data-theme="lagoon"] {--light:#123a3b;--accent-rgb:142,232,208;--pop-rgb:41,163,152}
  .card[data-theme="berry"] {--light:#431e42;--accent-rgb:255,172,218;--pop-rgb:199,97,160}
  .card .content {padding:1.5rem}
  .card [hidden]{display:none}
  .card p,.card details,.card form {margin-block:1rem}
  .card summary {cursor:pointer}
  .card :is(button,input):not(.action-btn) {color:#141418;background:#fff;border:0;cursor:pointer;
    font:inherit;padding:.55rem .8rem;margin:.25rem;border-radius:14px;max-width:100%;overflow-wrap:anywhere}
  .card button:not(.action-btn):hover {background:#80dbfa}
  .card input:not([type=checkbox]),.card textarea {width:95%;cursor:text}
  .card textarea {display:block;border:0;border-radius:10px;margin:.75rem auto;padding:.6rem;font:inherit}
  .card small {color:var(--text-muted)}
  .card video {border-radius:16px;width:100%;max-height:290px;background:black}
  .card .share-btn {background-color:transparent}
  .card #intro,.card #answer,.card #delivery {white-space:pre-wrap}
</style>`;

export const portableScript = `
/* mecard https://github.com/mgrau/mecard
${notice}
MiniSearch https://github.com/lucaong/minisearch
${searchNotice}
*/
(() => {
  ${vcard}
  const hosted = ['https:', 'http:'].includes(document.location?.protocol);
  const url = hosted ? document.location.origin + document.location.pathname : undefined;
  if (hosted) {
    for (const [key, value] of Object.entries({title:data.name,description:data.role,url})) {
      const tag = document.createElement('meta');
      tag.setAttribute('property', 'og:' + key);
      tag.content = value;
      document.head.appendChild(tag);
    }
    get('share').className = 'share-btn action-btn';
  }
  const text = buildVCard({name:data.name,title:data.role,email:data.email,url,links:[]});
  const bytes = new TextEncoder().encode(text);
  get('save').href = 'data:text/vcard;charset=utf-8;base64,' + btoa(String.fromCharCode(...bytes));
  ${card}
})();
const MiniSearch = (() => {
  ${searchEngine}
  return MiniSearch;
})();
`;
