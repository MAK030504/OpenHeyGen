/** Builds the one web page that plays an interactive video. */
export interface Choice { label: string; to: number }
export interface Screen { name: string; video: string; choices: Choice[] }

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Runs inside the exported page. Words are only ever set as text, never as markup. */
const PLAYER = `
const screens = JSON.parse(document.getElementById('screens').textContent);
const video = document.querySelector('video'); const choices = document.getElementById('choices');
function button(label, action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = action; choices.append(b); }
function show(at, play) {
  choices.replaceChildren(); video.src = screens[at].video; video.setAttribute('aria-label', screens[at].name);
  video.onended = () => {
    choices.replaceChildren();
    for (const c of screens[at].choices) button(c.label, () => show(c.to, true));
    button('Watch again', () => show(at, true));
    if (at !== 0) button('Start over', () => show(0, true));
    choices.querySelector('button').focus();
  };
  if (play) video.play().catch(() => {});
}
show(0, false);
`;

export function playerPage(title: string, screens: Screen[]): string {
  // "<" is written as \\u003c, so no name or label can end the script block.
  const data = JSON.stringify(screens).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:16px;box-sizing:border-box;background:#111;color:#fff;font:16px/1.4 system-ui,sans-serif;justify-items:center}
video{max-width:100%;max-height:75vh;background:#000;border-radius:12px}
#choices{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;min-height:44px}
button{min-height:44px;padding:0 20px;border:0;border-radius:22px;background:#fff;color:#111;font:inherit;font-weight:600;cursor:pointer}
h1{margin:0;font-size:20px;text-align:center}
</style></head><body><h1>${escapeHtml(title)}</h1><video controls playsinline></video><div id="choices"></div>
<script type="application/json" id="screens">${data}</script>
<script>${PLAYER}</script></body></html>`;
}
