import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4191/OpenHeyGen/';

export default defineConfig({
  testDir: './scripts/browser',
  testMatch: '**/*.browser.mjs',
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL, reducedMotion: 'reduce', serviceWorkers: 'block', screenshot: 'only-on-failure' },
  webServer: {
    // Serve the built files on a dedicated port without closing a developer's preview.
    command: 'vite preview apps/web --host 127.0.0.1 --port 4191 --strictPort --base /OpenHeyGen/ --bypass-lock',
    url: baseURL,
  },
});
