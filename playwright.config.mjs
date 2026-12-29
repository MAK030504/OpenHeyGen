import { defineConfig } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT || 4191);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Choose an unprivileged Playwright port.');
const baseURL = `http://127.0.0.1:${port}/OpenHeyGen/`;
const outDir = process.env.PLAYWRIGHT_ISOLATE ? `dist/${port}` : 'dist';

export default defineConfig({
  testDir: './scripts/browser',
  testMatch: '**/*.browser.mjs',
  outputDir: `test-results/${port}`,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL, reducedMotion: 'reduce', serviceWorkers: 'block', screenshot: 'only-on-failure' },
  webServer: {
    // Serve the built files on a dedicated port without closing a developer's preview.
    command: `vite preview apps/web --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort --base /OpenHeyGen/ --bypass-lock`,
    url: baseURL,
  },
});
