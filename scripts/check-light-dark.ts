import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Firefox ESR 115 predates `light-dark()`, and an unlowered value there falls
// back to `unset` with no error. dist/acorn is upstream's verbatim export, and
// each file's header says so.

const offenders = readdirSync('dist', { recursive: true })
  .map(String)
  .filter((f) => /\.css(\.js)?$/.test(f) && !f.startsWith('acorn'))
  .filter((f) => readFileSync(join('dist', f), 'utf8').includes('light-dark('));

if (offenders.length) {
  console.error(
    `Native light-dark() in dist (check cssOptions in litcss.ts and copyLowered in scripts/copy-assets.ts):\n  ${offenders.join('\n  ')}`,
  );
  process.exit(1);
}
console.log('no native light-dark() in dist');
