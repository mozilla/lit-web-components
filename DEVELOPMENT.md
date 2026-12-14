# Developing lit-web-components

How to build, test, and extend the library, and how the tokens, icons and illustrations are compiled from upstream. This file is the source of truth for how things work; code comments point here rather than repeat it.

## Prerequisites

- Node.js 24+ and npm.
- [Bun](https://bun.sh), used to run the token, icon and illustration build scripts (they are TypeScript, with no compile step).
- Playwright browsers for the tests — `npm run playwright:install` once (CI runs them from the pinned Playwright image instead).

## Setup

```sh
npm install
npm run generate   # compile tokens, icons and illustrations into src/generated (see below)
npm run dev        # Storybook at http://localhost:6006
```

`src/generated/` is produced by `npm run generate`, so run it whenever the vendored sources change.
`npm run build` does not run it for you. That is deliberate: you can build the library without regenerating if you have not validated changes to the vendored sources.

> Note: npm here uses an allow-scripts guard. The `esbuild` and `rs-module-lexer` install scripts must be approved (`allowScripts` in `package.json`). They are dev-only and never reach consumers.

## Scripts

| Script                              | What it does                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev` / `npm run storybook` | Storybook dev server                                                                                                       |
| `npm run generate`                  | Compile tokens, icons and illustrations (`build:tokens`, `build:icons`, `build:illustrations`) into `src/generated/`       |
| `npm run vendor`                    | Refresh `vendor/` from upstream (tokens, icons, illustrations); see [Updating from upstream](#updating-from-upstream)      |
| `npm run test`                      | Storybook-driven tests via Vitest (browser mode), watch                                                                    |
| `npm run test:browsers`             | One-shot cross-browser run (Chromium + Firefox + WebKit)                                                                   |
| `npm run test:coverage`             | Chromium-only run with v8 coverage + thresholds                                                                            |
| `npm run playwright:install`        | Install the Playwright browsers (Chromium, Firefox, WebKit) matching the pinned version                                    |
| `npm run test:visual`               | Compare visual snapshots locally (baselines are `-<browser>-linux`, so pixels only match in the container — use `:docker`) |
| `npm run test:visual:docker`        | Compare against the committed baselines in the pinned Playwright container (the reliable local check)                      |
| `npm run test:visual:update:docker` | Regenerate the committed baselines in the pinned Playwright container                                                      |
| `npm run test:esr:docker`           | Smoke-test `dist/` on a stock Firefox 115 ESR in the pinned Playwright container                                           |
| `npm run typecheck`                 | `tsc --noEmit`                                                                                                             |
| `npm run build`                     | Full library build into `dist/` (clean, lib, react, types, assets, manifest, then the `check-*` scripts)                   |
| `npm run build-storybook`           | Static Storybook build                                                                                                     |

## Project structure

```
src/
  base/moz-lit-element.ts        Base class: consumes theme/locale/contrast context
  base/input-element.ts          Form-associated base for form controls (+ input-common.css)
  context/                       @lit/context definitions (theme, locale, contrast)
  components/<name>/             One component: <name>.ts, <name>.css, <name>.stories.ts
  base.css                       Hand-authored document defaults (font, typography)
  generated/                     GENERATED: tokens.css, all-tokens.css, provider-tokens.css,
                                 tokens.ts, icon-options.ts, icons/*, icons.ts,
                                 illustrations/*, illustrations.ts, component-tokens/*,
                                 shared-component-tokens/*
vendor/                          Committed upstream copies (the build inputs)
  design-system/                 Vendored Firefox web token CSS (+ VENDOR.json)
  icons/                         Vendored Acorn icon SVGs (+ VENDOR.json)
  illustrations/                 Vendored Acorn illustration SVGs (+ VENDOR.json)
assets/icons/                    First-party icon SVGs (brand logos)
scripts/
  tokens/build.ts                Token post-processing (theme + contrast layers, TS outputs)
  icons/build.ts                 Icon pipeline
  illustrations/build.ts         Illustration pipeline
  */vendor.ts                    Refresh vendor/ from upstream
  clean.ts / copy-assets.ts      Build helpers
  check-light-dark.ts            Build check: no native light-dark() in dist/
  check-css-vars.ts              Build check: no var() that nothing defines
  inject-dts-attrs.ts            Adds attribute types to the emitted .d.ts
```

## Tokens, icons and illustrations come from upstream

The source of truth is Firefox's Nova design system. We vendor pinned snapshots of the CSS Firefox exports for the web and of FirefoxUX/acorn-icons, and use them verbatim.

### Tokens (`scripts/tokens/build.ts`)

Input: `vendor/design-system/`, a copy of Firefox's `toolkit/themes/shared/design-system/dist/web` (`acorn-tokens.css`, `acorn-tokens-all.css`, and `components/*.tokens.css`). The pinned revision is recorded in `vendor/design-system/VENDOR.json`.

The build only adds what the export lacks:

- The page-level `color-scheme` rules (`:root`, `:root[data-theme]`); see [Theming](#theming-light-and-dark).
- `<moz-provider>`'s theme layer: every token that transitively holds a `light-dark()`, redeclared so it resolves against the provider's scheme; see [Theming](#theming-light-and-dark).
- An app-driven `[data-contrast='high']` layer, mirroring each file's `@media (prefers-contrast)` overrides. Tokens that reference an overridden token are redeclared there too, because a custom property substitutes `var()` where it is declared — inherited from higher up, it would keep its normal-contrast value.
- `tokens.ts` (a typed token map with fully resolved values, plus `TokenName`) and `icon-options.ts` (the `IconSize` and `IconColor` scales, so `moz-icon`'s props cannot drift from the tokens).

Output:

- `tokens.css`: on `:root`, the foundation tokens plus the component tokens Firefox shares across widgets (`--button-*`, `--card-*`, `--input-*`, `--link-*`, `--panel-*`, …), with `@media (prefers-contrast)` and `@media (forced-colors)` layers, plus the page `color-scheme` rules.
- `provider-tokens.css`: the provider's theme and `[data-contrast='high']` layers for the `tokens.css` set, as `:host` rules. `moz-provider` adopts it as a shadow stylesheet.
- `all-tokens.css`: `tokens.css` plus every component's tokens, all at `:root`. The extra component tokens get their provider theme and contrast layers as document-level `moz-provider` rules.
- `component-tokens/<name>.css`: tokens Firefox scopes to one widget's `:host` (`--toggle-*`, `--badge-*`, …), with their own accessibility layers (`:host([data-contrast='high'])` for the app-driven one). The component imports it as a `CSSResult` via vite-plugin-lit-css, same as its `<name>.css`.
- `shared-component-tokens/<name>.css`: the shared tokens from `tokens.css`, split back out per component (`button.css`, `card.css`, …) as `:host` files. Every component used to ship its tokens this way in `dist/tokens/`, so these keep those files working for consumers. Our components don't import them.
- `tokens.ts` and `icon-options.ts`, as above.

### Icons (`scripts/icons/build.ts`)

Input: `vendor/icons/<size>/`, the desktop SVGs from `github.com/FirefoxUX/acorn-icons` (Acorn/Nova), plus `assets/icons/<size>/` for first-party SVGs we draw ourselves (brand logos). Both use the same `<size>/<name>-<size>.svg` layout and land in one registry; a name defined in both sources is an error rather than a silent override. `assets/` exists because `npm run vendor:icons` wipes `vendor/icons`.

Each icon is normalized for the web: `context-fill` becomes `currentColor`, the root `<svg>`'s fixed size is stripped, and a `viewBox` is ensured. Vendored icons additionally get a single hardcoded fill rewritten to `currentColor`; first-party ones do not, so a logo keeps its palette — write `fill="currentColor"` yourself if you want one to follow text color. Acorn draws each icon at several optical sizes, so each `(name, size)` is emitted as its own module (`icons/<name>-<size>.ts`) and the registry (`icons.ts`) maps name → available sizes → lazy loader; `moz-icon` picks the closest size and a consumer only bundles what it renders.

### Illustrations (`scripts/illustrations/build.ts`)

Input: `vendor/illustrations/`, the desktop `kit/` building blocks and `pictograms/` from the same acorn-icons release as the icons (its one-off `exports/` and `mobile/` assets aren't vendored).

Unlike icons, illustrations are full-colour artwork, so the build keeps their palette and intrinsic `width`/`height` (they render at natural size and scale down via CSS) and only tidies the markup. A trailing `-light`/`-dark` marks a theme variant, paired under one base name; anything else is a single theme-agnostic variant. Each is emitted as its own module (`illustrations/<name>[-<theme>].ts`) behind a lazy-loader registry (`illustrations.ts`), and `moz-illustration` picks the variant from the provider's resolved theme.

### Updating from upstream

The build scripts do not fetch anything; they compile the committed snapshot in `vendor/`. Three vendor scripts refresh it, each recording its source revision in the matching `VENDOR.json`:

- `npm run vendor:tokens` — Firefox's web token export from `github.com/mozilla-firefox/firefox`. Sparse-clones the source itself (set `FIREFOX_PATH` to reuse a local checkout, or `FIREFOX_REF` for a branch/tag).
- `npm run vendor:icons` — icons from `github.com/FirefoxUX/acorn-icons`, pinned to a release tag (override with `ACORN_ICONS_REF`).
- `npm run vendor:illustrations` — illustrations from the same repo and tag (same `ACORN_ICONS_REF`).

`npm run vendor` runs all three. Then run `npm run generate` and review the diff in Storybook.

Two workflows handle drift in CI (not the standard pipeline): the nightly `upstream-sync` for tokens, and `icons-sync`, which re-vendors icons and illustrations and opens a bump PR when acorn-icons cuts a newer release.

## Theming (light and dark)

Every Firefox ESR must work, and ESR 115 predates `light-dark()`, so every pipeline (lib, Storybook, both Vitest configs, examples) shares `cssOptions` from `litcss.ts`, which has Lightning CSS lower `light-dark(a, b)` into `var(--lightningcss-light, a) var(--lightningcss-dark, b)`. Wherever a stylesheet declares `color-scheme`, Lightning also emits the two switch properties, with a `prefers-color-scheme` media query for `light dark`. `scripts/copy-assets.ts` lowers the global stylesheets the same way, since they skip Vite, and `scripts/check-light-dark.ts` fails the build if a native `light-dark()` reaches `dist/` (outside the verbatim `dist/acorn/`). `scripts/check-css-vars.ts` also runs in the build and fails on a `var()` (without a fallback) that nothing defines.

The switches are plain inherited custom properties, so the rest follows from where they're set:

- **Page:** the token layer sets `color-scheme: light dark` on `:root` (follow the OS), and `:root[data-theme='light' | 'dark']` forces a scheme. These rules live in the generated `tokens.css` / `all-tokens.css`, not `base.css`: the lowered tokens are invalid without the switches, and an unlayered `base.css` rule would beat `data-theme`.
- **Subtree:** `<moz-provider>` declares `color-scheme` in `:host([theme])` rules, never inline, because only stylesheet rules get compiled into switches. `auto` declares nothing, so it inherits the page's or an outer provider's scheme. The switches inherit into its light DOM and into nested shadow roots, so lowered component styles resolve per subtree.
- **Tokens:** a custom property substitutes `var()` where it's declared, so a token on `:root` resolves against `:root`'s switches. `scripts/tokens/build.ts` emits `provider-tokens.css`, which redeclares every token that transitively holds a `light-dark()` (media variants included) on the provider's `:host`, where it resolves against the provider's switches. It's a shadow stylesheet rather than a document rule so it reaches providers inside other shadow roots, and a consumer's `moz-provider { … }` override still wins because outer-tree rules beat `:host`. The `:host([data-contrast='high'])` block comes after it, so high contrast still wins.
- **Context:** the provider resolves `auto` before passing it on (its own theme, else an outer provider's, else the page's `data-theme`), so JS consumers like `moz-illustration` agree with the CSS and only fall back to `prefers-color-scheme` for a true `auto`.

Consumers' own builds can't break this, since no `light-dark()` is left to rewrite. The cost is that a consumer's `:root` override of a color token doesn't reach inside a provider (the README says to override on `:root, moz-provider`), and setting `color-scheme` outside these rules doesn't switch the tokens.

## Accessibility / high contrast

High contrast is available two ways:

- OS-driven, automatically, through upstream's `@media (prefers-contrast)` and `@media (forced-colors)` layers (`:root` and component `:host`). The bare `(prefers-contrast)` query matches `less` and `custom` as well as `more`.
- App-driven, through `<moz-provider contrast="high">`. The provider sets a `data-contrast` attribute, and `MozLitElement` reflects it onto each component host so the component's own `:host([data-contrast='high'])` overrides apply. The provider's own shadow stylesheet carries the foundation overrides under `:host([data-contrast='high'])`, and they reach components by inheritance. A provider nested in a high-contrast one consumes that context and sets `data-contrast` on itself, so its theme redeclarations don't reset its subtree. The app trigger uses the prefers-contrast set only. forced-colors stays `@media`-only, because its system colors are meant to be controlled by the OS.

## Component status badges

Each component's story `meta` carries a status tag, which `storybook-addon-tag-badges` renders as a badge above the canvas (`.storybook/manager.ts` maps tags to badges). The statuses mirror Firefox's Storybook (its `addon-component-status`) — the same three levels in the same place — so a component means the same thing in both:

| Tag              | Badge          | Meaning                                                     |
| ---------------- | -------------- | ----------------------------------------------------------- |
| `stable`         | Stable         | Widely used, API settled.                                   |
| `in-development` | In Development | Actively being built out; may not be usable everywhere yet. |
| `unstable`       | Unstable       | Early stages, not ready for general use.                    |
| `new`            | New            | Added in the current minor. Drop it at the next one.        |

`new` also shows in the sidebar; the statuses don't, to keep the tree scannable. Badges are styled as `<moz-status-badge>` — the manager is React and can't mount the component, so `manager.ts` rebuilds its look from the same tokens and has to be kept in step with `moz-status-badge.css`.

Tag the `meta`, not individual stories: a component entry's tags are the intersection of all its stories' tags, so a tag on one story never badges the component.

## Testing

Tests are Storybook-driven: every story runs as a test in a real browser via Vitest's browser mode (Playwright). A story's `play` function is an interaction test, and `@storybook/addon-a11y` runs axe in the same pass, failing on violations. There is no separate component test suite.

```sh
npm run test              # watch
npm run test:browsers     # one-shot, Chromium + Firefox + WebKit
npm run test:coverage     # Chromium-only, v8 coverage + thresholds
```

A plain run exercises Chromium, Firefox and WebKit. Coverage uses the v8 provider, which only instruments Chromium, so the coverage run is Chromium-only; CI pairs it with a `--project=firefox --project=webkit` run so no engine runs twice.

Stories that exist only as tests are tagged `!dev` and `!autodocs`: they still run in Vitest but stay out of the sidebar and the docs page. Only a `/** */` comment directly above a story export shows in the docs; use `//` for notes meant for contributors.

### Visual snapshots

Visual regression is a separate run from the Storybook tests, defined in `vitest.visual.config.ts` with its specs in `tests/visual/`. It lives apart because Vitest anchors screenshot baselines to the test file's own directory; keeping the specs in `tests/visual/` is what puts the baselines there (`tests/visual/__screenshots__/`) instead of scattered beside each story under `src/`. The specs re-render the component matrices (they don't duplicate story logic beyond the markup) and assert with `toMatchScreenshot`.

There is one `<component>.visual.ts` spec per component, each importing the shared `snapshot` / `snapshotDark` / `snapshotContrast` helpers from `tests/visual/snapshot.ts` (which render the matrix in a themed `<moz-provider>` and own the shared tolerance). Every spec covers the component in the default light theme plus at least one dark (`snapshotDark`) and one high-contrast (`snapshotContrast`) variant — the two ambient modes the provider drives — usually by reusing one representative matrix across all three. Because baselines are keyed by the spec file's name, each component's PNGs live under its own `__screenshots__/<component>.visual.ts/` directory — so moving a test between files means moving its baselines too.

Pixel output depends on the browser build and fonts, so baselines are authoritative on one environment: the pinned Playwright Linux container. `npm run test:visual:fonts` installs Roboto into it (see `tests/visual/fonts.conf`); the Docker scripts and the `visual` CI job both run it, and without it every bold weight renders at regular. Each engine has its own committed `-<browser>-linux` baselines (local `-darwin` / `-win32` ones are git-ignored), and the `visual` CI job compares against them in that same container. Chromium covers every case; Firefox and WebKit cover the light theme only. Dark and high contrast are token-driven, so they don't vary by engine, and PNGs don't delta-compress, so per-engine copies would grow the repo on every regeneration without adding coverage. Wrap those cases in `chromiumTest` from `tests/visual/snapshot.ts`.

CPU architecture counts as part of that environment. The `:docker` scripts pass `--platform linux/amd64` to match CI's runner, because Chromium's arm64 and amd64 Linux builds are not pixel-identical — they ship different ICU data, so a control that formats a value through the platform (a `month` input renders `April 2026` on amd64 but `2026-04` on arm64) diverges. On Apple Silicon the run is emulated and therefore slower, but without the flag baselines generated locally would pass locally and fail CI, and the `-<browser>-linux` filename gives no hint which architecture produced them.

To add or refresh baselines, regenerate them in the container so they match CI, then review and commit the PNGs:

```sh
npm run test:visual:update:docker   # requires Docker running
```

The mismatch output (`*-actual.png` / `*-diff.png`) is git-ignored; CI uploads it as an artifact when the `visual` job fails.

### Firefox ESR 115 smoke tests

Every Firefox ESR must work, and Playwright's Firefox is a patched current release, so it can't show what ESR 115 does. `tests/esr/` downloads a stock Firefox 115 ESR and geckodriver (pinned and checksummed in `tests/esr/setup.ts`, cached in `.esr/`), builds a fixture page from `dist/`, and drives it over WebDriver. The checks cover what ESR 115 is most likely to break: every component module parsing and rendering, and each light/dark path (OS default, `data-theme`, `<moz-provider theme>`, nested high contrast, component-internal `light-dark()`) resolving to real colors.

The builds are linux-x64 only, so run them in the container like the visual snapshots:

```sh
npm run test:esr:docker   # requires Docker running
```

The `esr` CI job runs the same steps. To bump Firefox, take the newest `115.x esr` from archive.mozilla.org and update its URL and `SHA256SUMS` entry together.

## Build output (`dist/`)

`npm run build` produces:

- ES modules that mirror `src/` (per-component files, code-split icons); `lit` and `@lit/context` stay external.
- `.d.ts` type declarations and maps.
- `custom-elements.json` (Custom Elements Manifest).
- `foundation.css` (tokens + base in one import), `tokens/tokens.css`, `all-tokens.css` and `base.css`, plus `tokens/<component>.css` (each component's raw `:host` token layer, from `component-tokens/` and `shared-component-tokens/`; not the recommended consumption path, but available).
- `acorn/`: a straight copy of `vendor/design-system/` (Firefox's web token export plus `VENDOR.json`), for consumers who want upstream's files unmodified.
- `react/index.js`: the React wrappers, with `@lit/react` bundled and react and lit kept external.

## Conventions

- Elements use the `moz-` prefix, matching Firefox.
- Components extend `MozLitElement` (the shared base) to consume ambient context.
- Foundation tokens and the component tokens Firefox shares across widgets are global (`:root`); widget-specific tokens are scoped to `:host`.
- Never hardcode colors or spacing in a component; reference tokens instead.
- Text inherits the shared line-height (`shared.css` on `:host`, `base.css` on `:root`). `normal` varies by engine and OS, so don't reintroduce it; set a component's own `line-height` only for single-line controls that need it tighter (button, chip, badge). Inner form controls need `font: inherit` to pick it up.
- `type` vs `variant`. Use `type` when the value is a semantic category that carries meaning and maps to distinct affordances — an icon, a color, an ARIA/severity treatment — e.g. `moz-message-bar` (`info`/`warning`/`success`/`error`/`critical`), `moz-badge` (`beta`/`new`). Use `variant` when the value is an interchangeable presentational or structural style with no semantic payload — e.g. `moz-button` (`primary`/`destructive`/`ghost`/`muted`), `moz-card` (`accordion`), `moz-dialog` (`modal`/`inline`). Firefox packs button styles into `type`; we deliberately use `variant` there because those are styles, not categories.
- Leading/trailing icons are `icon-start` / `icon-end` (an `IconName` from the set); `icon-only` makes a square icon button — on `moz-button` it takes either a bare boolean (name supplied as visually-hidden slotted text) or a string, which it renders as the visually-hidden accessible name. A slot (`icon`) is added only where arbitrary markup — an image, a logo — is also wanted (e.g. `moz-page-header`). On form controls `icon-start` is the in-field icon; a `label-icon` sits in the label (the shared `labelContent` helper renders it for both the control's built-in label and `moz-label`).
- Events are named `moz-<component>:<verb>` and dispatched `{ bubbles: true, composed: true }` (plus `cancelable` for a preventable action). Any payload gets an exported `<Name>Detail` interface. Present tense is the request (`:dismiss`), past tense the completed notification (`:dismissed`). Form controls are the deliberate exception: they re-emit the platform's `input` / `change` (composed) so they behave like native fields for consumers and form libraries.
- Form controls extend `MozBaseInputElement` (`src/base/input-element.ts`, styled by `input-common.css`), not `MozLitElement` directly. It provides `ElementInternals` form participation, the label/description scaffolding, validation mirroring, and the `inputLayout` modes; a subclass only implements `inputTemplate()`. See `moz-input-text`.
- Shared render/behavior helpers live in `src/base/`: `slots.ts` (`slotHasContent`), `roving.ts` (`rovingIndex` for arrow-key groups), `icon-button.ts` (`iconButton` for close/back/clear controls), `label-content.ts` (`labelContent` for the shared label icon/text/required markup), and `attrs.ts` (`attrs` for attributes whose names aren't known at author time). Reuse them rather than re-implementing.
- A text-like control subclasses `moz-input-text` rather than `MozBaseInputElement`, to inherit the `.field` box, the in-field icon, and the clear button. It customizes through three hooks: `inputType` (the native `type`), `inputAttributes` (extra attributes on the `<input>`, applied with `attrs()` — this is how `moz-input-number` adds `min`/`max`/`step` without redeclaring the field), and `fieldEndTemplate()` (trailing in-field controls, as `moz-input-password`'s reveal toggle does).
- Booleans are opt-in and default `false`, including opt-outs — `hide-spinner`, `hide-reveal`. A property defaulting to `true` can't be turned off by leaving its attribute out (`?foo=${false}` removes the attribute, then reflection puts it straight back), so an affordance that is on by default gets a negative attribute name instead.
- A component's styles live in a sibling `<name>.css`, imported as a Lit `CSSResult` (`import styles from './<name>.css'`) via vite-plugin-lit-css, and composed with the token layer: `static styles = [<name>Tokens, styles]`. This matches Firefox and the enterprise-console frontend, and keeps the CSS diffable against Firefox's own component CSS. The document-level `base.css` / `tokens.css` are the exception: they load as global `:root` stylesheets and are excluded from the transform.
