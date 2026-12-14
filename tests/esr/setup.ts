import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import type { TestProject } from 'vitest/node';

// Pinned and checksummed. Bump FIREFOX to the newest 115.x ESR point release
// (archive.mozilla.org/pub/firefox/releases/); geckodriver's support table
// lists the oldest Firefox each release still drives.
const FIREFOX = {
  url: 'https://archive.mozilla.org/pub/firefox/releases/115.47.0esr/linux-x86_64/en-US/firefox-115.47.0esr.tar.bz2',
  sha256: 'acae058f21ca96eeb6d045d9e57b6d0b8ad199ce85fdb7dd0689a2ee0a0b8704',
};
const GECKODRIVER = {
  url: 'https://github.com/mozilla/geckodriver/releases/download/v0.37.1/geckodriver-v0.37.1-linux64.tar.gz',
  sha256: 'e815130ea95983e162ae91843b48d3a3ce991735635fce83a647afde21e09f7e',
};
const CACHE = resolve('.esr');
const CONFIG = 'tests/esr/vite.config.ts';
const DRIVER_PORT = 4444;

declare module 'vitest' {
  export interface ProvidedContext {
    esr: { driverUrl: string; fixtureUrl: string; firefox: string };
  }
}

async function download({ url, sha256 }: typeof FIREFOX, dir: string) {
  const stamp = join(dir, '.sha256');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === sha256) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha256) throw new Error(`${url}: sha256 ${actual}`);
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, url.split('/').pop() as string);
  writeFileSync(archive, bytes);
  execFileSync('tar', ['-xf', archive, '-C', dir]);
  writeFileSync(stamp, sha256);
}

async function waitForDriver(url: string) {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${url}/status`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`geckodriver didn't start at ${url}`);
}

export default async function setup(project: TestProject) {
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    throw new Error(
      'The ESR 115 smoke tests need linux-x64 builds; run `npm run test:esr:docker`.',
    );
  }
  if (!existsSync('dist/index.js')) {
    throw new Error('Run `npm run build` first: the smoke tests load dist/.');
  }

  await download(FIREFOX, join(CACHE, 'firefox'));
  await download(GECKODRIVER, join(CACHE, 'geckodriver'));

  await build({ configFile: CONFIG, logLevel: 'warn' });
  const server = await preview({ configFile: CONFIG, logLevel: 'warn' });
  const fixtureUrl = server.resolvedUrls?.local[0];
  if (!fixtureUrl) throw new Error('vite preview has no local URL');

  const driverUrl = `http://127.0.0.1:${DRIVER_PORT}`;
  const driver = spawn(
    join(CACHE, 'geckodriver', 'geckodriver'),
    ['--port', String(DRIVER_PORT)],
    { stdio: 'ignore' },
  );
  await waitForDriver(driverUrl);

  project.provide('esr', {
    driverUrl,
    fixtureUrl,
    firefox: join(CACHE, 'firefox', 'firefox', 'firefox'),
  });

  return async () => {
    driver.kill();
    await server.close();
  };
}
