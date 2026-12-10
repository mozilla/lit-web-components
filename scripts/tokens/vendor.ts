import { execSync } from 'node:child_process';
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Vendor Firefox's web token export (the CSS `mach buildtokens` writes for
// non-chrome consumers) from github.com/mozilla-firefox/firefox into
// vendor/design-system/. Sparse-clones the source itself; set FIREFOX_PATH to
// reuse a local checkout, or FIREFOX_REF for a branch/tag. Run
// `npm run generate` afterwards.

const REPO = resolve(import.meta.dirname, '..', '..');
const FIREFOX_REPO = 'github.com/mozilla-firefox/firefox';
const WEB_SUBPATH = 'toolkit/themes/shared/design-system/dist/web';

const tmp = join(REPO, '.firefox-tmp');
let firefox: string;
let cloned = false;
if (process.env.FIREFOX_PATH) {
  firefox = resolve(process.env.FIREFOX_PATH);
} else {
  const ref = process.env.FIREFOX_REF;
  rmSync(tmp, { recursive: true, force: true });
  execSync(
    `git clone --depth 1 --filter=blob:none --sparse ${
      ref ? `--branch "${ref}" ` : ''
    }"https://${FIREFOX_REPO}.git" "${tmp}"`,
    { stdio: 'inherit' },
  );
  execSync(`git -C "${tmp}" sparse-checkout set "${WEB_SUBPATH}"`, {
    stdio: 'inherit',
  });
  firefox = tmp;
  cloned = true;
}

const src = join(firefox, WEB_SUBPATH);
// Fail loud: a missing source would otherwise wipe the vendored snapshot.
if (!existsSync(join(src, 'acorn-tokens.css'))) {
  throw new Error(`Firefox web token export not found at ${src}`);
}

const revision = execSync(`git -C "${firefox}" rev-parse HEAD`, {
  encoding: 'utf8',
}).trim();

const dest = join(REPO, 'vendor/design-system');
rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });
writeFileSync(
  join(dest, 'VENDOR.json'),
  `${JSON.stringify(
    {
      source: `firefox: ${WEB_SUBPATH}`,
      repo: FIREFOX_REPO,
      revision,
      vendored: new Date().toISOString().slice(0, 10),
      notes:
        'Verbatim copy of the web token export. scripts/tokens/build.ts adds the app-driven contrast layer and TS outputs.',
    },
    null,
    2,
  )}\n`,
);

if (cloned) rmSync(tmp, { recursive: true, force: true });

console.log(
  `vendored web tokens from ${FIREFOX_REPO} @ ${revision.slice(0, 12)}`,
);
