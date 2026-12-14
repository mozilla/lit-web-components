import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, inject, it } from 'vitest';
import { Session } from './webdriver';

// Firefox ESR 115 predates `light-dark()`, so these check the lowered output
// end to end: every theming path resolves real colors, and every component
// module parses and registers.

const { driverUrl, fixtureUrl, firefox } = inject('esr');

interface Manifest {
  modules: { declarations?: { customElement?: boolean; tagName?: string }[] }[];
}
const manifest: Manifest = JSON.parse(
  readFileSync('dist/custom-elements.json', 'utf8'),
);
const tags = manifest.modules.flatMap((m) =>
  (m.declarations ?? []).flatMap((d) =>
    d.customElement && d.tagName ? [d.tagName] : [],
  ),
);

let page: Session;

beforeAll(async () => {
  page = await Session.start(driverUrl, {
    browserName: 'firefox',
    'moz:firefoxOptions': {
      binary: firefox,
      args: ['-headless'],
      // Pin the OS scheme so "follows the OS" has one expected answer.
      prefs: { 'ui.systemUsesDarkTheme': 0 },
    },
  });
  await page.navigate(fixtureUrl);
});

afterAll(() => page?.end());

beforeEach(async () => {
  await page.run(() => {
    document.getElementById('root')!.replaceChildren();
    delete document.documentElement.dataset.theme;
  });
});

// Renders markup into the fixture, waits for it to upgrade and settle, then
// returns the computed background of each `.surface` and the expected color of
// each `expect` value, both as rgb() strings so they compare like with like.
function render(markup: string, expected: string[]) {
  return page.run(
    async (markup: string, expected: string[]) => {
      const root = document.getElementById('root')!;
      root.innerHTML = markup;
      await Promise.all(
        [...root.querySelectorAll('*')]
          .filter((el) => el.localName.includes('-'))
          .map(async (el) => {
            await customElements.whenDefined(el.localName);
            await (el as Element & { updateComplete?: Promise<unknown> })
              .updateComplete;
          }),
      );
      await new Promise(requestAnimationFrame);
      const probe = document.createElement('div');
      document.body.append(probe);
      const colors = expected.map((value) => {
        probe.style.backgroundColor = value;
        return getComputedStyle(probe).backgroundColor;
      });
      probe.remove();
      const surfaces = [...root.querySelectorAll('.surface')].map(
        (el) => getComputedStyle(el).backgroundColor,
      );
      return { surfaces, colors };
    },
    markup,
    expected,
  );
}

const LIGHT = 'var(--color-gray-05)';
const DARK = 'var(--color-gray-85)';
const surface = `<div class="surface" style="background: var(--background-color-canvas)">x</div>`;

it('runs in Firefox 115', async () => {
  expect(await page.run(() => navigator.userAgent)).toMatch(/Firefox\/115\./);
});

it('loads every component without errors', async () => {
  expect(tags.length).toBeGreaterThan(30);
  const result = await page.run(
    (tags: string[]) => ({
      errors: (window as unknown as { errors: string[] }).errors,
      undefinedTags: tags.filter((t) => !customElements.get(t)),
    }),
    tags,
  );
  expect(result).toEqual({ errors: [], undefinedTags: [] });
});

it('renders every component without errors', async () => {
  const failures = await page.run(async (tags: string[]) => {
    const root = document.getElementById('root')!;
    const errors = (window as unknown as { errors: string[] }).errors;
    const failed: Record<string, string> = {};
    for (const tag of tags) {
      const before = errors.length;
      const el = document.createElement(tag) as Element & {
        updateComplete?: Promise<unknown>;
      };
      root.replaceChildren(el);
      try {
        await el.updateComplete;
        await new Promise(requestAnimationFrame);
      } catch (e) {
        failed[tag] = String(e);
      }
      if (errors.length > before) failed[tag] ??= errors[before];
    }
    return failed;
  }, tags);
  expect(failures).toEqual({});
});

it('follows the OS by default', async () => {
  const { surfaces, colors } = await render(surface, [LIGHT]);
  expect(surfaces).toEqual(colors);
});

it('switches the page with data-theme', async () => {
  await page.run(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  const { surfaces, colors } = await render(surface, [DARK]);
  expect(surfaces).toEqual(colors);
});

it('pins a subtree with <moz-provider theme>', async () => {
  const { surfaces, colors } = await render(
    `<moz-provider theme="dark">${surface}
      <moz-provider theme="light">${surface}</moz-provider>
    </moz-provider>`,
    [DARK, LIGHT],
  );
  expect(surfaces).toEqual(colors);
});

it('inherits the page theme in an auto provider', async () => {
  await page.run(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  const { surfaces, colors } = await render(
    `<moz-provider theme="auto">${surface}</moz-provider>`,
    [DARK],
  );
  expect(surfaces).toEqual(colors);
});

it('keeps high contrast through a nested provider', async () => {
  const { surfaces, colors } = await render(
    `<moz-provider contrast="high">
      <moz-provider theme="dark">${surface}</moz-provider>
    </moz-provider>`,
    ['#000'],
  );
  expect(surfaces).toEqual(colors);
});

it('lowers light-dark() inside component styles', async () => {
  // moz-checkbox's mark is one of the component-internal light-dark() values.
  const result = await page.run(async () => {
    const root = document.getElementById('root')!;
    root.innerHTML = `<moz-provider theme="light"><moz-checkbox checked label="a"></moz-checkbox></moz-provider>
      <moz-provider theme="dark"><moz-checkbox checked label="b"></moz-checkbox></moz-provider>`;
    const boxes = [...root.querySelectorAll('moz-checkbox')];
    await customElements.whenDefined('moz-checkbox');
    await Promise.all(
      boxes.map(
        (b) =>
          (b as Element & { updateComplete: Promise<unknown> }).updateComplete,
      ),
    );
    const probe = document.createElement('div');
    document.body.append(probe);
    const resolve = (value: string) => {
      probe.style.color = value;
      return getComputedStyle(probe).color;
    };
    const expected = [
      resolve('var(--color-white)'),
      resolve('var(--color-gray-70)'),
    ];
    probe.remove();
    const marks = boxes.map(
      (b) => getComputedStyle(b.shadowRoot!.querySelector('.mark')!).color,
    );
    return { marks, expected };
  });
  expect(result.marks).toEqual(result.expected);
});

it('styles form-control states without custom states', async () => {
  // ElementInternals.states is Firefox 126+, so ESR 115 relies on the
  // data-state mirror for both the JS and the :host([data-state~=...]) rules.
  const result = await page.run(async () => {
    const root = document.getElementById('root')!;
    root.innerHTML = `<moz-input-text label="a" disabled></moz-input-text>
      <moz-input-text label="b"></moz-input-text>`;
    const [off, on] = [
      ...root.querySelectorAll('moz-input-text'),
    ] as (Element & {
      updateComplete: Promise<unknown>;
    })[];
    await Promise.all([off.updateComplete, on.updateComplete]);
    return {
      state: off.getAttribute('data-state'),
      cursors: [getComputedStyle(off).cursor, getComputedStyle(on).cursor],
    };
  });
  expect(result.state).toBe('disabled');
  expect(result.cursors[0]).toBe('not-allowed');
  expect(result.cursors[1]).not.toBe('not-allowed');
});
