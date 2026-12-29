import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';
import offline from './patches/offline.mjs';

export default defineConfig({
  base: './',
  plugins: [offline(), tailwind()],
  esbuild: { jsx: 'automatic' },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'esnext' },
  worker: { format: 'es', plugins: () => [offline()] },
});
