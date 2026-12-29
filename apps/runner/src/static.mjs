import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { RunnerError } from './errors.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};
const notFound = () => new RunnerError(404, 'not-found', 'There is no file here.');

/** Maps a request path to a real file inside root, or throws 404. Links that lead out of root are refused. */
export async function resolveStatic(root, rawPath) {
  let path;
  try { path = decodeURIComponent(rawPath); } catch { throw notFound(); }
  const parts = path.split('/').filter(Boolean);
  // Dot files cover "..", and Windows treats backslash and colon as path syntax.
  if (/[\0\\:]/.test(path) || parts.some((p) => p.startsWith('.'))) throw notFound();
  const base = await realpath(root).catch(() => {
    throw new RunnerError(503, 'not-built', 'The web app has not been built yet. Run "npm run build" in the project folder, then reload.');
  });
  const file = await realpath(join(base, ...(parts.length ? parts : ['index.html']))).catch(() => { throw notFound(); });
  if (!file.startsWith(base + sep) || !(await stat(file)).isFile()) throw notFound();
  return file;
}

export async function serveStatic(root, rawPath, req, res) {
  const file = await resolveStatic(root, rawPath);
  const { size } = await stat(file);
  res.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': size,
    'cache-control': rawPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return void res.end();
  await pipeline(createReadStream(file), res);
}
