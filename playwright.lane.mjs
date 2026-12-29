import { defineConfig } from '@playwright/test';
import config from './playwright.config.mjs';

const port = Number(process.env.PORT || 45820);
const baseURL = `http://127.0.0.1:${port}/OpenHeyGen/`;

export default defineConfig({
  ...config,
  workers: 1,
  outputDir: 'test-results/lane-' + port,
  use: { ...config.use, baseURL },
  webServer: {
    command: `node_modules/.bin/vite apps/web --host 127.0.0.1 --port ${port} --strictPort --bypass-lock --base /OpenHeyGen/`,
    url: baseURL,
  },
});
