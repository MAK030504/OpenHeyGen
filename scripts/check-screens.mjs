import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { runnerImport } from 'vite';
import { publicScreen, screenPath, screens } from '../apps/web/src/pages/platform/routes.ts';
import { parseRoute } from '../apps/web/src/router.ts';
import { sourceClip } from './browser/marker-video.mjs';

const base = new URL(process.argv[2]);
const output = 'artifacts/screens';
await mkdir(output, { recursive: true });

// Vite resolves the registry's TSX icons. The page components themselves stay lazy.
const { module: { features } } = await runnerImport(fileURLToPath(new URL('../apps/web/src/features.ts', import.meta.url)));
const workspace = new Set(features.map(feature => feature.page));
const routes = [
  '#/', ...features.map(feature => '#/' + feature.page), ...Object.keys(screens).map(screenPath),
  '#/creative/video', '#/creative/image', '#/creative/voice', '#/creative/music',
];
const failures = [];
const checkedFiles = new Set();
function fail(screen, reason) {
  const message = `[${screen}] ${reason instanceof Error ? reason.stack : reason}`;
  failures.push(message);
  console.error(message);
}

function contentSelector(hash) {
  const { page, id } = parseRoute(hash);
  if (page === 'landing') return '#root h1';
  if (page === 'studio' && id) return '.ed';
  const screen = publicScreen(page, id);
  if (screen) return `main[data-screen="${screen}"]`;
  assert(workspace.has(page), `Unknown destination ${hash}`);
  return `.sh-app[data-page="${page}"] main.sh-main`;
}

// A visible shell, loading indicator or list of related tools cannot stand in for the page.
async function checkContent(root) {
  await root.waitFor({ state: 'visible' });
  await root.locator('.pg-loading:visible').first().waitFor({ state: 'hidden' });
  const text = await root.innerText();
  assert.doesNotMatch(text, /This page (stopped working|does not exist)|This (project|video) is not in this browser|This project could not be opened/i);
  const visible = await root.evaluate(element => {
    const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      if (node.textContent.trim().length < 2 || node.parentElement.closest('.sr-only,.hp-stats,.hp-related,script,style')) continue;
      if (!node.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width && box.height && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth) return true;
    }
    return false;
  });
  assert(visible, 'No visible content in the viewport');
}

async function checkLinks(page, queue, source) {
  const links = await page.locator('a[href]').evaluateAll(anchors => anchors.map(a => a.getAttribute('href').trim()));
  for (const href of new Set(links)) {
    try {
      assert(href && href !== '#', 'Empty link');
      const url = new URL(href, page.url());
      assert(!url.protocol.startsWith('javascript'), 'Invalid navigation');
      if (url.origin !== base.origin || url.protocol === 'blob:') continue;
      if (url.pathname === base.pathname) {
        const hash = url.hash || '#/';
        assert(hash.startsWith('#/'), 'Invalid hash route');
        contentSelector(hash);
        // Model and price filters share one screen, even for a catalogue with hundreds of rows.
        const route = hash.replace(/^(#\/(?:rates|imagine))\?model=.*$/, '$1');
        if (!queue.has(route)) queue.set(route, source);
      } else if (!checkedFiles.has(url.href)) {
        const response = await page.request.get(url.href, { timeout: 10_000 });
        assert(response.ok(), `HTTP ${response.status()}`);
        assert(!response.headers()['content-type']?.includes('text/html'), 'Expected a file, received the app shell');
        checkedFiles.add(url.href);
      }
    } catch (error) {
      fail(source, `Broken link "${href}" (${error.message})`);
    }
  }
}

async function openWatch(page) {
  // Use the app's shared-video import so Watch opens a playable local export.
  const { buffer } = await sourceClip(page);
  const query = new URLSearchParams({ clip: buffer.toString('base64url'), type: 'video/webm', title: 'Review clip' });
  await page.evaluate(hash => { location.hash = hash; }, '#/watch?' + query);
  await page.getByRole('button', { name: 'Save and review locally' }).click();
  await page.waitForFunction(() => document.querySelector('.wa-player video')?.videoWidth > 0);
}

async function openTimeline(page) {
  await page.getByRole('button', { name: 'Project menu' }).click();
  await page.getByRole('menuitem', { name: 'Video timeline' }).click();
  await page.getByRole('button', { name: 'Start with my files' }).click({ timeout: 35_000 });
  const frame = page.locator('iframe[title="Studio multitrack editor"]');
  await frame.waitFor({ state: 'visible' });
  const root = frame.contentFrame().locator('#root');
  await root.locator('button:visible').first().waitFor();
  await checkContent(root);
}

async function checkViewport(browser, device, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  context.setDefaultTimeout(15_000);
  const queue = new Map(routes.map(hash => [hash, 'registry']));
  let index = 0;
  for (const [hash, source] of queue) {
    const page = await context.newPage();
    let screen = `${device} ${hash}`;
    const capture = async name => {
      const file = name.replace(/[^a-z0-9_-]+/gi, '-').slice(0, 90);
      await page.screenshot({ path: `${output}/${device}-${++index}-${file}.png`, animations: 'disabled' });
    };
    page.on('crash', () => fail(screen, 'Browser tab crashed'));
    page.on('pageerror', error => fail(screen, error));
    page.on('console', message => {
      if (message.type() === 'error') fail(screen, `${message.text()} ${message.location().url}`);
    });
    page.on('response', response => {
      if (response.status() >= 400) fail(screen, `HTTP ${response.status()} ${response.url()}`);
    });
    try {
      console.log(screen);
      const watch = hash === '#/watch';
      const response = await page.goto(new URL(watch ? '#/videos' : hash, base).href);
      assert(response?.ok(), `Navigation failed for ${hash}`);
      if (watch) await openWatch(page);
      await page.waitForLoadState('networkidle', { timeout: 30_000 });
      await checkContent(page.locator(contentSelector(hash)).first());
      await checkLinks(page, queue, screen);
      await capture(hash.slice(2) || 'landing');

      if (hash === '#/home') {
        screen = `${device} Studio`;
        const name = device === 'phone' ? 'New video' : 'Create New';
        await page.getByRole('button', { name, exact: true }).click();
        await page.getByRole('button', { name: 'Open the studio', exact: true }).click();
        await page.waitForURL(/#\/studio\/[^/?]+$/);
        await page.locator('.ed-text').first().waitFor({ state: 'attached' });
        await checkContent(page.locator('.ed'));
        await checkLinks(page, queue, screen);
        await capture('studio');

        screen = `${device} timeline`;
        await openTimeline(page);
        await capture('timeline');
      }
    } catch (error) {
      fail(`${screen} from ${source}`, error);
      await capture('failed-' + screen).catch(error => fail(screen, error));
    } finally {
      await page.close();
    }
  }
  await context.close();
}

const browser = await chromium.launch();
try {
  await checkViewport(browser, 'desktop', { width: 1440, height: 900 });
  await checkViewport(browser, 'phone', { width: 390, height: 844 });
} finally {
  await browser.close();
}
if (failures.length) throw Error(`${failures.length} screen checks failed. See errors above and screenshots in ${output}.`);
