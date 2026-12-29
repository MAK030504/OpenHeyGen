import { defineConfig } from 'vitest/config';

/** The runner is left out on purpose: it has no dependencies and uses node --test. Run it with npm run test:runner. */
// Bound simultaneous DOM environments so they fit alongside a running local model.
export default defineConfig({ test: { maxWorkers: 2, include: ['packages/*/test/**/*.test.ts', 'apps/web/src/**/*.test.{ts,tsx,mts}', 'apps/web/test/**/*.test.mts'] } });
