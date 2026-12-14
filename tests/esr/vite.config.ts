import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Builds the page the smoke tests load, from dist/ as a consumer would get it.
// CSS isn't minified, so ESR 115 gets our stylesheets without a consumer's
// Lightning CSS pass quietly fixing (or masking) them.
export default defineConfig({
  root: import.meta.dirname,
  resolve: { dedupe: ['lit', '@lit/context'] },
  css: { transformer: 'postcss' },
  build: {
    outDir: resolve(import.meta.dirname, '../../.esr/fixture'),
    emptyOutDir: true,
    target: 'firefox115',
    cssMinify: false,
  },
});
