import { useState } from 'react';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { go } from '../../router.ts';
import { newKit } from './kits.ts';
import { cleanPicture } from '../common/photo.ts';
import { publicFile } from '../common/public-file.ts';
import { useTask } from '../common/use-task.ts';
import { readable } from './styles.ts';

export function readBrand(html: string, address?: string) {
  // Template contents are inert. Page scripts, external styles and images are never inserted.
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  const name = (
    root.querySelector('meta[property="og:site_name"]')?.getAttribute('content') ||
    root.querySelector('title')?.textContent ||
    'My brand'
  )
    .trim()
    .slice(0, 80);
  const css = [
    root.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ...[...root.querySelectorAll('style,[style]')].map((el) => (el.tagName === 'STYLE' ? el.textContent : el.getAttribute('style'))),
  ].join(' ');
  const counts = new Map<string, number>();
  for (const m of css.matchAll(/#([a-f0-9]{6}|[a-f0-9]{3})\b/gi)) {
    const color = '#' + (m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!).toLowerCase();
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const colors = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!).slice(0, 8);
  if (!colors.length) throw Error('No inline hex colors found. Save the HTML with styles embedded or import a CSS file.');
  if (colors.length === 1) colors.push(readable(colors[0]!));
  const fonts = [...new Set([...css.matchAll(/font-family\s*:\s*["']?([a-z0-9 -]{2,50})/gi)].map((m) => m[1]!.trim()))];
  const logo =
    root.querySelector('img[alt*="logo" i],img[src*="logo" i]')?.getAttribute('src') ||
    root.querySelector('link[rel*="icon" i]')?.getAttribute('href');
  let picture = '';
  if (logo)
    try {
      const u = new URL(logo, address);
      if (u.protocol === 'https:' && !u.username && !u.password) picture = u.href;
    } catch {}
  return { name, colors, fonts, picture };
}
export function Website() {
  const { store } = useApp(),
    task = useTask();
  const [open, set] = useState(false),
    [address, write] = useState(''),
    [data, show] = useState<ReturnType<typeof readBrand>>(),
    [logo, check] = useState(false);
  const read = (file?: File) =>
    task.run(async ({ signal }) => {
      show(undefined);
      check(false);
      const blob = file ?? (await publicFile(address, 2, signal));
      if (blob.size > 2 * 1024 ** 2) throw Error('Choose an HTML or CSS file up to 2 MB.');
      const raw = await blob.text();
      const css = blob.type === 'text/css' || file?.name.endsWith('.css');
      show(readBrand(css ? '<style>' + raw + '</style>' : raw, file ? undefined : address));
    });
  const save = () =>
    task.run(async ({ signal }) => {
      if (!data) return;
      const kit = newKit(data.name, data.colors);
      const font = data.fonts.find((s) =>
        ['Arial', 'Georgia', 'Verdana', 'Courier New', 'Times New Roman', 'Trebuchet MS', 'Helvetica', 'system-ui'].includes(s),
      );
      if (font) kit.fonts = { Body: { id: crypto.randomUUID(), name: font } };
      if (logo && data.picture) {
        const picture = await cleanPicture(await publicFile(data.picture, 8, signal));
        kit.logoAssetId = (await store.addAsset({ kind: 'image', name: data.name + ' logo', blob: picture })).id;
      }
      try {
        await store.brandKits.put(kit);
      } catch (e) {
        if (kit.logoAssetId) await store.assets.remove(kit.logoAssetId);
        throw e;
      }
      go('brand/' + kit.id);
    });
  return (
    <>
      <Button onClick={() => set(true)}>Read it from a website</Button>
      <Modal title="Read a website" open={open} onClose={() => set(false)}>
        <div className="pg-stack">
          <p>Use a site you manage. Read the page directly or choose an HTML or CSS file. External stylesheets are skipped.</p>
          <input
            className="input"
            type="url"
            aria-label="Website address"
            placeholder="https://example.org"
            value={address}
            onChange={(e) => write(e.target.value)}
          />
          <Button disabled={!address || task.busy} onClick={() => void read()}>
            Read colors and fonts
          </Button>
          <label>
            Local file
            <input
              type="file"
              accept=".css,.html,.htm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void read(f);
                e.target.value = '';
              }}
            />
          </label>
          {data ? (
            <>
              <h3>{data.name}</h3>
              <div className="pg-row">
                {data.colors.map((c, i) => (
                  <input
                    key={i}
                    aria-label={`Color ${i + 1}`}
                    type="color"
                    value={c}
                    onChange={(e) => show({ ...data, colors: data.colors.map((x, j) => (j === i ? e.target.value : x)) })}
                  />
                ))}
              </div>
              {data.fonts.length ? <p>Suggested fonts · {data.fonts.join(', ')}</p> : null}
              {data.picture ? (
                <label style={{ overflowWrap: 'anywhere' }}>
                  <input type="checkbox" checked={logo} onChange={(e) => check(e.target.checked)} /> Import the logo I can use from{' '}
                  {data.picture}
                </label>
              ) : null}
              <Button variant="primary" disabled={task.busy} onClick={() => void save()}>
                Create brand system
              </Button>
            </>
          ) : null}
          {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
        </div>
      </Modal>
    </>
  );
}
