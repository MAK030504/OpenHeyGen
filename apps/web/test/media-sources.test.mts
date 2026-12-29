import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const inventory = readFileSync('docs/media-sources.md', 'utf8');
const mediaIn = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.(?:avif|gif|jpe?g|m4a|m4v|mov|mp[34]|ogg|png|svg|wav|web[mp])$/i.test(file))
  .map((file) => join(folder, file));
const assets = mediaIn('apps/web/public');
const runs = mediaIn('docs/local-runs');

test('the video and recording offered by the tools match their generation records', () => {
  for (const [file, source] of [
    ['apps/web/public/showcase/seaside.mp4', 'docs/showcase-video.json'],
    ['apps/web/public/showcase/speech.wav', 'docs/local-runs/speech.json'],
    ['docs/local-runs/postcard.mp4', 'docs/local-runs/postcard.json'],
  ] as const) {
    const record = JSON.parse(readFileSync(source, 'utf8'));
    expect(createHash('sha256').update(readFileSync(file)).digest('hex'), file).toBe(record.sha256);
  }
});

test('bundled assets and demonstration media have working source links', () => {
  const links = new Set(
    Array.from(inventory.matchAll(/\]\(([^)]+)\)/g), (match) => match[1]!)
      .filter((target) => !target.startsWith('https://'))
      .map((target) => resolve('docs', target)),
  );
  expect([...links].filter((file) => !existsSync(file))).toEqual([]);
  expect([...assets, ...runs].filter((file) => !links.has(resolve(file)))).toEqual([]);
  const proof = resolve('docs/local-runs/wan');
  if (['mp4', 'jpg', 'json'].some((extension) => existsSync(proof + '.' + extension))) {
    for (const extension of ['mp4', 'jpg', 'json']) expect(links.has(proof + '.' + extension)).toBe(true);
    const report = JSON.parse(readFileSync(proof + '.json', 'utf8'));
    const digest = createHash('sha256').update(readFileSync(proof + '.mp4')).digest('hex');
    expect(report.sha256).toBe(digest);
    expect(report.stored).toBe(digest);
  }
});

test('every bundled picture matches its recorded model, prompt, size and checksum', () => {
  const images: { path: string; model: string; prompt: string; bytes: number; sha256: string }[] =
    JSON.parse(readFileSync('docs/showcase-images.json', 'utf8'));
  expect(images.map((image) => resolve(image.path)).sort())
    .toEqual(assets.filter((file) => /\.(?:avif|jpe?g)$/i.test(file)).map((file) => resolve(file)).sort());
  for (const image of images) {
    expect(image.model, image.path).toMatch(/^ImagineArt /);
    expect(image.prompt.trim().length, image.path).toBeGreaterThan(0);
    const data = readFileSync(image.path);
    expect(data.length, image.path).toBe(image.bytes);
    expect(createHash('sha256').update(data).digest('hex'), image.path).toBe(image.sha256);
  }
});
