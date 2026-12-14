import { defineConfig } from 'vitest/config';

// Smoke tests against a stock Firefox 115 ESR, the oldest ESR we support
// (`npm run test:esr:docker`). See tests/esr/setup.ts.
export default defineConfig({
  test: {
    include: ['tests/esr/**/*.test.ts'],
    globalSetup: ['tests/esr/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
