// Build the isolated editor with its own React and media versions. Stage the
// same static assets in Vite's public directory for local use and Pages.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cwd = join(root, 'vendor/freecut');
const output = join(cwd, 'dist');
const target = join(root, 'apps/web/public/timeline');
const stamp = join(cwd, 'node_modules/.studio-lock');
const hash = createHash('sha256').update(readFileSync(join(cwd, 'package-lock.json'))).digest('hex');
const run = (...args) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== hash) {
  run(process.env.npm_execpath, 'ci', '--ignore-scripts', '--include=dev', '--no-fund', '--no-audit');
  writeFileSync(stamp, hash);
}
run('node_modules/vite/bin/vite.js', 'build');
execFileSync(process.execPath, ['scripts/timeline-notices.mjs', output], { cwd: root, stdio: 'inherit' });
rmSync(target, { recursive: true, force: true });
cpSync(output, target, { recursive: true });
