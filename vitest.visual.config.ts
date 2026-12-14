import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { cssOptions, litCssPlugin } from './litcss.ts';

// Visual-regression run; see DEVELOPMENT.md, Visual snapshots.
export default defineConfig({
  plugins: [litCssPlugin()],
  css: cssOptions,
  resolve: {
    dedupe: ['lit', '@lit/context'],
  },
  test: {
    include: ['tests/visual/**/*.visual.ts'],
    // Emit the browsable HTML visual-regression report (reference vs actual per
    // snapshot) alongside the console output. Open visual-report/index.html, or
    // `npm run test:visual:report` to serve it; CI uploads it as an artifact.
    reporters: ['default', ['html', { outputDir: 'visual-report' }]],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [
        { browser: 'chromium' },
        { browser: 'firefox' },
        { browser: 'webkit' },
      ],
    },
  },
});
