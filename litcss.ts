import browserslist from 'browserslist';
import { browserslistToTargets } from 'lightningcss';
import type { CSSOptions } from 'vite';
import litCss from 'vite-plugin-lit-css';

// Import component `*.css` as Lit CSSResults; exclude the document-level globals
// (base.css, tokens.css), which load as plain :root stylesheets. Every pipeline
// that loads a component (lib, react, storybook, vitest) needs this, once each.
export const litCssPlugin = () =>
  litCss({ exclude: ['**/base.css', '**/generated/tokens.css'] });

// Every pipeline uses this so tests and Storybook run the lowered CSS that
// ships. The browserslist includes Firefox ESR 115, which predates
// `light-dark()`; DEVELOPMENT.md's Theming section has the mechanism.
export const cssOptions: CSSOptions = {
  transformer: 'lightningcss',
  lightningcss: { targets: browserslistToTargets(browserslist()) },
};
