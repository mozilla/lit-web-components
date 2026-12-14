import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import browserslist from 'browserslist';
import { browserslistToTargets, transform } from 'lightningcss';

// These skip Vite, so lower them to match cssOptions in litcss.ts. Lightning
// CSS drops comments, so carry the leading MPL notice and banner over.
const targets = browserslistToTargets(browserslist());
function copyLowered(from: string, to: string) {
  const css = readFileSync(from, 'utf8');
  const leading = css.match(/^(?:\s*\/\*[\s\S]*?\*\/)*\s*/)?.[0] ?? '';
  const { code } = transform({
    filename: from,
    code: Buffer.from(css),
    targets,
  });
  writeFileSync(to, `${leading.trimEnd()}\n${code}`);
}

// Copy the CSS the JS graph doesn't import (loaded as global stylesheets) into
// dist so the ./tokens.css and ./base.css package exports resolve.
const copies: Array<[string, string]> = [
  ['src/generated/tokens.css', 'dist/tokens/tokens.css'],
  ['src/generated/all-tokens.css', 'dist/all-tokens.css'],
  ['src/base.css', 'dist/base.css'],
];

for (const [from, to] of copies) {
  mkdirSync(dirname(to), { recursive: true });
  copyLowered(from, to);
  console.log(`copied ${from} -> ${to}`);
}

// Convenience barrel: one import that pulls in tokens + base defaults. The
// granular ./tokens.css and ./base.css entries remain for advanced use.
writeFileSync(
  'dist/foundation.css',
  "@import './tokens/tokens.css';\n@import './base.css';\n",
);
console.log('wrote dist/foundation.css');

// Each component's token layer as raw :host CSS at dist/tokens/<name>.css. A
// convenience for consumers; the components already get their tokens.
mkdirSync('dist/tokens', { recursive: true });
for (const dir of [
  'src/generated/component-tokens',
  'src/generated/shared-component-tokens',
]) {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.css'))) {
    copyLowered(join(dir, file), `dist/tokens/${file}`);
  }
}
console.log('wrote dist/tokens/<component>.css');

// Firefox's web token export as vendored, for consumers who want upstream's
// files without our additions. VENDOR.json records the revision. Left
// unlowered, so each file carries the support caveat instead.
const ACORN_NOTE = `/* Unmodified Firefox web token export. Uses native light-dark(), so it needs
 * Firefox 120+ / Chrome 123+ / Safari 17.5+, and lacks the data-theme,
 * <moz-provider theme> and [data-contrast] rules. For Firefox ESR 115 and the components, use
 * @mozilla/lit-web-components/tokens.css or all-tokens.css instead. */
`;
cpSync('vendor/design-system', 'dist/acorn', { recursive: true });
for (const file of readdirSync('dist/acorn', { recursive: true })) {
  const path = join('dist/acorn', String(file));
  if (!path.endsWith('.css')) continue;
  writeFileSync(path, ACORN_NOTE + readFileSync(path, 'utf8'));
}
console.log('copied vendor/design-system -> dist/acorn');

// Drop the per-icon .d.ts (+ maps). Each icon module is an internal SVG-string
// chunk; the public types live in icons.d.ts. The lazy-imported .js are kept.
const iconsDist = 'dist/generated/icons';
if (existsSync(iconsDist)) {
  let pruned = 0;
  for (const f of readdirSync(iconsDist)) {
    if (f.endsWith('.d.ts') || f.endsWith('.d.ts.map')) {
      rmSync(join(iconsDist, f));
      pruned++;
    }
  }
  console.log(`pruned ${pruned} icon declaration files`);
}
