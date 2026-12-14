import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

// Turn Firefox's vendored web token export into src/generated. The CSS values
// are upstream's, verbatim; this only adds what the export lacks:
//   - the page-level color-scheme switch and the per-provider theme layer
//     (see themeBlock),
//   - an app-driven `[data-contrast='high']` layer (see contrastBlock),
//   - shared-component-tokens/<c>.css, the legacy per-component files,
//   - tokens.ts (typed token map) and icon-options.ts (moz-icon's scales).
//
//   vendor/design-system/acorn-tokens.css      -> tokens.css
//   vendor/design-system/acorn-tokens-all.css  -> all-tokens.css
//   vendor/design-system/components/<c>.css    -> component-tokens/<c>.css

const VENDOR = 'vendor/design-system';
const OUT = 'src/generated';
const HEADER =
  "/* Generated from Firefox's web token export (vendor/design-system). Do not edit. */";

interface Block {
  prelude: string;
  decls: Map<string, string>;
  children: Block[];
}

function parse(css: string): Block {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const root: Block = { prelude: '', decls: new Map(), children: [] };
  const stack = [root];
  let pending = '';
  const flushDecls = (block: Block, chunk: string) => {
    for (const [, name, value] of chunk.matchAll(/(--[\w-]+)\s*:([^;]+);/g)) {
      block.decls.set(name, value.trim().replace(/\s+/g, ' '));
    }
  };
  for (const ch of text) {
    if (ch === '{') {
      const split = pending.lastIndexOf(';') + 1;
      const current = stack[stack.length - 1];
      flushDecls(current, pending.slice(0, split));
      const child: Block = {
        prelude: pending.slice(split).trim().replace(/\s+/g, ' '),
        decls: new Map(),
        children: [],
      };
      current.children.push(child);
      stack.push(child);
      pending = '';
    } else if (ch === '}') {
      // A block's last declaration may omit its semicolon.
      flushDecls(stack.pop() as Block, `${pending};`);
      pending = '';
    } else {
      pending += ch;
    }
  }
  return root;
}

interface TokenFile {
  selector: ':root' | ':host';
  base: Map<string, string>;
  contrast: Map<string, string>;
  forced: Map<string, string>;
}

function read(css: string, file: string): TokenFile {
  const layer = parse(css).children.find((b) => b.prelude.startsWith('@layer'));
  const top = layer?.children.find(
    (b) => b.prelude === ':root' || b.prelude === ':host',
  );
  if (!layer || !top) {
    throw new Error(`${file}: expected @layer { :root | :host { ... } }`);
  }
  const selector = top.prelude as TokenFile['selector'];
  const media = (feature: string) =>
    layer.children
      .find((b) => b.prelude.startsWith(`@media (${feature}`))
      ?.children.find((b) => b.prelude === selector)?.decls ?? new Map();
  return {
    selector,
    base: top.decls,
    contrast: media('prefers-contrast'),
    forced: media('forced-colors'),
  };
}

const refs = (value: string) =>
  [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);

// System colours are only authoritative under OS forced-colors. The app-driven
// toggle wants true black/white for the active color-scheme instead.
const TRUE_BLACK_WHITE: Record<string, string> = {
  Canvas: 'light-dark(#fff, #000)',
  CanvasText: 'light-dark(#000, #fff)',
};

// <moz-provider contrast="high"> sets data-contrast on itself, and
// MozLitElement reflects it onto each component host. Mirror the
// prefers-contrast overrides under that attribute. forced-colors stays
// @media-only: its system colours are the OS's to control.
//
// Every token that (transitively) references an overridden one is redeclared
// too: a custom property substitutes var() where it's declared, so one resolved
// higher up and inherited would keep its normal-contrast value.
//
// At document level, match only the outermost data-contrast element (the
// provider). Matching reflected hosts too would override their own :host
// declarations (e.g. a selected chip's `--icon-color: currentColor`), since
// outer-tree rules beat :host ones.
function contrastBlock({ selector, base, contrast }: TokenFile): string {
  if (!contrast.size) return '';
  const lines = new Map<string, string>();
  for (const [name, value] of contrast) {
    lines.set(name, TRUE_BLACK_WHITE[value] ?? value);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const [name, value] of base) {
      if (lines.has(name) || !refs(value).some((r) => lines.has(r))) continue;
      lines.set(name, value);
      grew = true;
    }
  }
  // A provider nested inside a high-contrast one is matched too, or its
  // themeBlock redeclarations would reset its subtree to normal contrast.
  const target =
    selector === ':root'
      ? "[data-contrast='high']:not(:where([data-contrast='high']) *),\n  :where([data-contrast='high']) moz-provider"
      : ":host([data-contrast='high'])";
  const body = [...lines].map(([n, v]) => `    ${n}: ${v};`).join('\n');
  return `\n  ${target} {\n${body}\n  }\n`;
}

const declBlock = (
  selector: string,
  decls: Map<string, string>,
  indent = '  ',
) =>
  `${indent}${selector} {\n${[...decls].map(([n, v]) => `${indent}  ${n}: ${v};`).join('\n')}\n${indent}}\n`;

// A lowered `light-dark()` resolves against the `--lightningcss-*` switches of
// the element that declares it, so a provider's color-scheme can't reach tokens
// on :root. Redeclare every token that (transitively) holds one on
// moz-provider, media variants included. See DEVELOPMENT.md's Theming section.
//
// The :root color-scheme rules are here, not in base.css: the lowered tokens
// are invalid without them, and an unlayered base.css rule would beat
// data-theme.
function themeBlock({ selector, base, contrast, forced }: TokenFile): string {
  if (selector !== ':root') return '';
  const all = [base, contrast, forced];
  const names = new Set<string>();
  for (const decls of all) {
    for (const [name, value] of decls) {
      if (value.includes('light-dark(')) names.add(name);
    }
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const decls of all) {
      for (const [name, value] of decls) {
        if (names.has(name) || !refs(value).some((r) => names.has(r))) continue;
        names.add(name);
        grew = true;
      }
    }
  }
  const pick = (decls: Map<string, string>) =>
    new Map([...decls].filter(([n]) => names.has(n)));
  let out = `
  :root {
    color-scheme: light dark;
  }

  :root[data-theme='light'] {
    color-scheme: light;
  }

  :root[data-theme='dark'] {
    color-scheme: dark;
  }

${declBlock('moz-provider', pick(base))}`;
  for (const [query, decls] of [
    ['(prefers-contrast)', contrast],
    ['(forced-colors)', forced],
  ] as const) {
    const picked = pick(decls);
    if (picked.size) {
      out += `\n  @media ${query} {\n${declBlock('moz-provider', picked, '    ')}  }\n`;
    }
  }
  return out;
}

// Swap upstream's "run `mach buildtokens`" banner for ours (the MPL notice
// stays) and append the theme and contrast layers inside the closing @layer
// brace. Contrast comes last so it wins on a provider that has both.
function emit(css: string, file: string, preamble = ''): TokenFile {
  const tokens = read(css, file);
  const body = css
    .replace(/\/\* DO NOT EDIT[\s\S]*?\*\/\n*/, '')
    .replace('@layer', `${HEADER}\n${preamble}@layer`)
    .replace(/\}\s*$/, `${themeBlock(tokens)}${contrastBlock(tokens)}}\n`);
  writeFileSync(join(OUT, file), body);
  return tokens;
}

mkdirSync(OUT, { recursive: true });
rmSync(join(OUT, 'component-tokens'), { recursive: true, force: true });
mkdirSync(join(OUT, 'component-tokens'));

const foundation = emit(
  readFileSync(join(VENDOR, 'acorn-tokens.css'), 'utf8'),
  'tokens.css',
);
emit(
  readFileSync(join(VENDOR, 'acorn-tokens-all.css'), 'utf8'),
  'all-tokens.css',
  `/* Opt-in: tokens.css plus every component's tokens at :root. Use when you
   need component-level custom properties (e.g. --toggle-*, --badge-*) in your
   own app, outside the components. */\n`,
);

const componentFiles = readdirSync(join(VENDOR, 'components')).filter((f) =>
  f.endsWith('.tokens.css'),
);
for (const f of componentFiles) {
  const name = f.replace(/^moz-/, '').replace(/\.tokens\.css$/, '');
  emit(
    readFileSync(join(VENDOR, 'components', f), 'utf8'),
    join('component-tokens', `${name}.css`),
  );
}

// Before we adopted upstream's export, every component's tokens shipped as its
// own :host file in dist/tokens/. Upstream puts the tokens shared across
// widgets on :root, so split those back out by name prefix to keep the old
// files working for consumers. Our components don't import these; they inherit
// the :root tokens.
const SHARED_COMPONENTS = [
  'button',
  'card',
  'checkbox',
  'dialog',
  'info-bar',
  'input',
  'link',
  'page',
  'panel',
  'panel-menuitem',
  'popup',
  'sidebar',
  'table',
  'toolbar',
  'toolbarbutton',
  'toolbarseparator',
  'toolbox',
];
// Longest prefix wins, so --panel-menuitem-* doesn't land in panel.
const ownerOf = (token: string) =>
  SHARED_COMPONENTS.filter((c) => token.startsWith(`--${c}-`)).sort(
    (a, b) => b.length - a.length,
  )[0];
const owned = (decls: Map<string, string>, component: string) =>
  new Map([...decls].filter(([n]) => ownerOf(n) === component));
rmSync(join(OUT, 'shared-component-tokens'), { recursive: true, force: true });
mkdirSync(join(OUT, 'shared-component-tokens'));
for (const component of SHARED_COMPONENTS) {
  const tokens: TokenFile = {
    selector: ':host',
    base: owned(foundation.base, component),
    contrast: owned(foundation.contrast, component),
    forced: owned(foundation.forced, component),
  };
  if (!tokens.base.size) {
    throw new Error(
      `No --${component}-* tokens in acorn-tokens.css; drop it from SHARED_COMPONENTS if upstream removed them.`,
    );
  }
  let body = declBlock(':host', tokens.base);
  for (const [query, decls] of [
    ['(prefers-contrast)', tokens.contrast],
    ['(forced-colors)', tokens.forced],
  ] as const) {
    if (decls.size) {
      body += `\n  @media ${query} {\n${declBlock(':host', decls, '    ')}  }\n`;
    }
  }
  writeFileSync(
    join(OUT, 'shared-component-tokens', `${component}.css`),
    `${HEADER}\n@layer acorn.tokens {\n${body}${contrastBlock(tokens)}}\n`,
  );
}

// tokens.ts carries fully resolved values, so expand var() (with fallbacks,
// which can nest) against the :root declarations.
function resolveValue(value: string, seen = new Set<string>()): string {
  let out = value;
  for (let start = out.indexOf('var('); start !== -1; ) {
    let depth = 0;
    let comma = -1;
    let end = start + 3;
    for (; end < out.length; end++) {
      if (out[end] === '(') depth++;
      else if (out[end] === ')' && --depth === 0) break;
      else if (out[end] === ',' && depth === 1 && comma === -1) comma = end;
    }
    const name = out.slice(start + 4, comma === -1 ? end : comma).trim();
    const fallback =
      comma === -1 ? undefined : out.slice(comma + 1, end).trim();
    const own = foundation.base.get(name);
    let replacement: string | undefined;
    if (own !== undefined && !seen.has(name)) {
      replacement = resolveValue(own, new Set([...seen, name]));
    } else if (fallback !== undefined) {
      replacement = resolveValue(fallback, seen);
    }
    if (replacement === undefined) {
      start = out.indexOf('var(', end);
      continue;
    }
    out = out.slice(0, start) + replacement + out.slice(end + 1);
    start = out.indexOf('var(', start + replacement.length);
  }
  return out;
}

const names = [...foundation.base.keys()];
writeFileSync(
  join(OUT, 'tokens.ts'),
  `${HEADER}
export const tokens = {
${names.map((n) => `  '${n}': ${JSON.stringify(resolveValue(foundation.base.get(n) as string))},`).join('\n')}
} as const;

export type TokenName =
  | ${names.map((n) => `'${n}'`).join('\n  | ')};
`,
);

// Ties moz-icon's size/color props to the scales tokens.css actually defines.
const SIZE_ORDER = ['xsmall', 'small', 'medium', 'large', 'xlarge', 'xxlarge'];
const COLOR_ORDER = [
  'default',
  'information',
  'success',
  'warning',
  'critical',
  'accent-primary-desaturated',
];
const iconSizes = SIZE_ORDER.filter((s) =>
  foundation.base.has(`--icon-size-${s}`),
);
const iconColors = COLOR_ORDER.filter(
  (c) => c === 'default' || foundation.base.has(`--icon-color-${c}`),
);
writeFileSync(
  join(OUT, 'icon-options.ts'),
  `${HEADER}
export const iconSizes = [
${iconSizes.map((s) => `  ${JSON.stringify(s)},`).join('\n')}
] as const;
export type IconSize = (typeof iconSizes)[number];

export const iconColors = [
${iconColors.map((c) => `  ${JSON.stringify(c)},`).join('\n')}
] as const;
export type IconColor = (typeof iconColors)[number];
`,
);

console.log(
  `tokens built -> ${OUT}/{tokens,all-tokens}.css, tokens.ts, icon-options.ts + ${componentFiles.length} component-tokens + ${SHARED_COMPONENTS.length} shared-component-tokens files`,
);
