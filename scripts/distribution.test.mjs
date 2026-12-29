import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

function check(dir) {
  return execFileSync(process.execPath, ['scripts/check-distribution.mjs', dir], { encoding: 'utf8', stdio: 'pipe' });
}

test('the production website contains both browser workers and the original notices', () => {
  assert.match(check('apps/web/dist'), /Browser distribution verified/);
});

test('the scan rejects native files, Node imports, missing workers and lost notices', t => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-bundle-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyFileSync('apps/web/dist/third-party-notices.txt', join(dir, 'third-party-notices.txt'));
  assert.throws(() => check(dir), /Expected both/);

  const binary = join(dir, 'native.node');
  writeFileSync(binary, 'test');
  assert.throws(() => check(dir), /Native Node library/);
  rmSync(binary);

  for (const specifier of ['transformers.node.mjs', 'sharp', 'onnxruntime-node']) {
    writeFileSync(join(dir, 'asset.js'), 'import "' + specifier + '";');
    assert.throws(() => check(dir), /Unexpected Node-only import/);
  }
  const notices = join(dir, 'third-party-notices.txt');
  const original = readFileSync(notices, 'utf8');
  writeFileSync(notices, original.replaceAll('onnxruntime-common ', ''));
  assert.throws(() => check(dir), /Missing ONNX Runtime Common notice/);
  writeFileSync(notices, original.replace('THIRD PARTY SOFTWARE NOTICES AND INFORMATION', ''));
  assert.throws(() => check(dir), /Missing ONNX Runtime consolidated notice/);
  writeFileSync(join(dir, 'third-party-notices.txt'), '');
  assert.throws(() => check(dir), /Missing browser Transformers notice/);
});
