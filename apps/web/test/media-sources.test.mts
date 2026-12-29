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

test('the video and recording offered by the tools match the local generation records', () => {
  for (const file of ['postcard.mp4', 'speech.wav']) {
    const record = JSON.parse(readFileSync('docs/local-runs/' + file.split('.')[0] + '.json', 'utf8'));
    const sample = readFileSync('apps/web/public/showcase/' + file);
    expect(createHash('sha256').update(sample).digest('hex')).toBe(record.sha256);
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

test('every bundled JPEG matches its recorded generation and original use', () => {
  const log = JSON.parse(readFileSync('docs/local-runs/sample-images.json', 'utf8'));
  const images: { file: string; sourceFile: string; sha256: string; originalPngSha256: string; prompt: string }[] = log.images;
  const files = images.map((image) => resolve(image.file));
  expect(files.sort()).toEqual(assets.filter((file) => /\.jpe?g$/i.test(file)).map((file) => resolve(file)).sort());
  for (const image of images) {
    expect(image.prompt.trim().length).toBeGreaterThan(0);
    expect(image.originalPngSha256).toMatch(/^[0-9a-f]{64}$/);
    const first = images.find((entry) => entry.file === image.sourceFile);
    expect(first).toEqual({ ...image, file: image.sourceFile });
    const digest = createHash('sha256').update(readFileSync(image.file)).digest('hex');
    expect(digest, image.file).toBe(image.sha256);
  }
});
