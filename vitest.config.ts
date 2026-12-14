import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { cssOptions, litCssPlugin } from './litcss';

// Storybook-driven tests; DEVELOPMENT.md's Testing section covers the setup.
// v8 coverage only instruments Chromium, so a --coverage run drops the others.
const withCoverage = process.argv.includes('--coverage');

export default defineConfig({
  // litCssPlugin transforms component `*.css` imports; the Storybook build/dev
  // server picks it up from vite.config.ts, but this Vitest run doesn't load
  // that config, so it registers its own (see litcss.ts — once per pipeline).
  plugins: [litCssPlugin(), storybookTest({ configDir: '.storybook' })],
  css: cssOptions,
  // The run logs "Multiple versions of Lit loaded" — a known upstream Storybook
  // bug (storybookjs/storybook#31507), dev/test-only and harmless.
  test: {
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: withCoverage
        ? [{ browser: 'chromium' }]
        : [
            { browser: 'chromium' },
            { browser: 'firefox' },
            { browser: 'webkit' },
          ],
    },
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [
        'src/generated/**',
        'src/**/*.stories.ts',
        'src/**/index.ts',
        'src/index.ts',
        'src/react/**',
      ],
      // A regression floor just under current coverage; ratchet up as the
      // suite grows. Keeping it close to actual is what catches slow erosion.
      thresholds: {
        statements: 94,
        lines: 96,
        functions: 95,
        branches: 78,
      },
    },
  },
});
