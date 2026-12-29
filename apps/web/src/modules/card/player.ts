import { page } from '../common/html.ts';
import { MiniSearch, portableScript, portableStyles } from './portable.ts';
import { bindCard } from './controls.js';
import controls from './controls.js?raw';

export function questions(notes: string) {
  const rows = notes.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!rows.length || rows.length > 40) throw Error('Enter between 1 and 40 topics.');
  const seen = new Set<string>();
  return rows.map((line, i) => {
    const [label, ...rest] = line.split('|');
    const topic = label?.trim(), answer = rest.join('|').trim();
    if (!topic || !answer) throw Error('Separate the topic and answer on line ' + (i + 1) + ' with |.');
    const key = topic.toLocaleLowerCase();
    if (seen.has(key)) throw Error('Give each topic a different name. Check line ' + (i + 1) + '.');
    seen.add(key);
    return { topic, answer };
  });
}

export interface Card {
  name: string; role: string; intro: string; email: string; img: string;
  faq: ReturnType<typeof questions>; videos: string[]; theme?: string;
}

const markup = `
    ${portableStyles}
    <article class="card" id="card"><div class="content">
      <div class="photo-wrap" id="portrait"><div class="photo-glow"></div>
        <img class="photo" alt="Portrait" id="photo"></div>
      <video id="clip" hidden playsinline controls aria-label="Recorded response"></video>
      <h1 class="name" id="name"></h1><p class="sub-title" id="role"></p><p id="intro"></p>
      <button id="speak">Play greeting</button><button id="stop" hidden>Stop</button>
      <small role="status" id="playback"></small>
      <p>Ask about these topics</p><div id="topics"></div>
      <form id="form"><input placeholder="Ask about my work" aria-label="Question" id="question" maxlength="300" required><button>Ask</button></form>
      <p id="answer" aria-live="polite"></p>
      <small>I answer from prepared topics. Your questions stay on this device.</small>
      <div class="actions">
        <a id="save" class="action-btn save-btn" download="profile.vcf">Save contact</a>
        <button id="share" class="action-btn" hidden>Share card</button>
      </div>
      <small id="share-note" role="status"></small>
      <details id="messages" hidden><summary>Leave a message</summary>
        <form id="compose" autocomplete="off">
          <p>To <b id="recipient"></b></p>
          <label>Message<textarea required rows="4" maxlength="500" id="message"></textarea></label>
          <label><input required id="allow" type="checkbox">I agree to share this message and my email address with the card owner so they can reply.</label>
          <p><small>Review the draft in your email app and press Send there. Your questions are left out.</small></p>
          <button>Open email draft</button>
          <p role="status" id="delivery"></p>
        </form>
      </details>
    </div></article>`;

/** Preview and export share the controls. Only the standalone file needs
 * inline script. The isolated preview gets its listeners from Studio. */
export function previewCard(host: HTMLElement, card: Card) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  // Static template and vendored styles only. Profile values use textContent.
  root.innerHTML = markup.replaceAll(':root', ':host');
  const stop = bindCard(root, card, MiniSearch, true);
  return () => {
    stop();
    root.replaceChildren();
  };
}

export function cardPage(card: Card) {
  const script = portableScript + controls.replace('export function bindCard', 'function bindCard');
  return page('Personal card', markup, card, script + '\nbindCard(document, data, MiniSearch);');
}
