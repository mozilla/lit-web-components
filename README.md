# lit-web-components

![CI](https://www.shieldcn.dev/github/ci/mozilla/lit-web-components.svg?variant=secondary&size=xs&font=jetbrains-mono)
![License](https://www.shieldcn.dev/github/license/mozilla/lit-web-components.svg?variant=outline&size=xs&font=jetbrains-mono)
---

[![npm Version](https://www.shieldcn.dev/npm/@mozilla/lit-web-components.svg?variant=secondary&size=xs&font=jetbrains-mono&color=CB3837)](https://www.npmjs.com/package/@mozilla/lit-web-components)
[![Docs · Storybook](https://www.shieldcn.dev/badge/Docs-Storybook-FF4785.svg?logo=storybook&variant=branded&size=xs&font=jetbrains-mono)](https://lit-web-components.quick.mozilla.cloud)
---

Mozilla Nova-styled web components written in TypeScript with [Lit](https://lit.dev). The design tokens come from Firefox's [Nova design system](https://searchfox.org/firefox-main/source/toolkit/themes/shared/design-system), and the icons and illustrations from [FirefoxUX/acorn-icons](https://github.com/FirefoxUX/acorn-icons), so the components match Firefox and can be kept up to date with it.

> [!NOTE]
> This project is still in development and may experience changes. This project is also built by and for the AMO team primarily and not the Acorn team.

## What's inside

- `<moz-provider>` wraps your app and supplies theme, locale, and high contrast to the components inside it. The components rely on it.
- The Nova design tokens, as CSS custom properties and a typed map.
- A set of Nova-styled components:
  - Actions: `<moz-button>` (default / primary / destructive / ghost / muted, plus icon-only; `menu-id` points it at a panel list), `<moz-chip>`, `<moz-panel-list>` with `<moz-panel-item>` and `<moz-panel-row>` (an anchored action menu, with an optional header, subheadings, separators and submenus).
  - Surfaces & layout: `<moz-card>`, `<moz-details>`, `<moz-dialog>`, `<moz-box-group>` with `<moz-box-item>` / `<moz-box-button>` / `<moz-box-link>`.
  - Navigation & structure: `<moz-page-nav>`, `<moz-breadcrumb>`, `<moz-segmented-control>`, `<moz-page-header>`, `<moz-pagination>` (Previous / numbered pages / Next, truncating long runs).
  - Forms: `<moz-input-text>` (text / email / url / tel), `<moz-input-search>` (debounced search field), `<moz-checkbox>` (with `<moz-checkbox-all>` for select-all and `<moz-checkbox-visual>` for display-only), `<moz-select>` (the platform popup, or a `<moz-panel-list>` one via `popup="panel"`), `<moz-radio-group>` with `<moz-radio>`, `<moz-toggle>` (a switch), `<moz-label>`, `<moz-fieldset>` — form-associated, with built-in labelling, description, and validation.
  - Status & feedback: `<moz-message-bar>`, `<moz-badge>`, `<moz-status-badge>` (a status-colored pill), `<moz-status-dot>` (a status dot), `<moz-five-star>` (a read-only or selectable star rating).
  - Primitives: `<moz-icon>` renders a named icon from the Nova set; `<moz-illustration>` renders a named illustration (kit pieces and pictograms), following the ambient theme for its light/dark variants.

These are standard custom elements, so they work in plain HTML and in any framework (React, Vue, Svelte, and so on). Typed React wrappers are included for a more idiomatic React API.

## Installation

Published to [npm](https://www.npmjs.com/package/@mozilla/lit-web-components) as `@mozilla/lit-web-components` — a public scoped package, so no registry configuration or token is needed:

```sh
npm install @mozilla/lit-web-components
```

`lit` and `@lit/context` are dependencies and install automatically. `react` and `react-dom` are optional peer dependencies, needed only if you use the `@mozilla/lit-web-components/react` entry.

## Quick start

Load the token layer once at your app root, wrap your app in a `<moz-provider>`, then import and use the components.

```js
// Once, at the app entry: the foundation (tokens + document defaults).
import '@mozilla/lit-web-components/foundation.css';

// Import the provider and the components you use (they self-register):
import '@mozilla/lit-web-components/components/moz-provider';
import '@mozilla/lit-web-components/components/moz-button';
import '@mozilla/lit-web-components/components/moz-icon';
```

`foundation.css` is everything you need, but you can also import style sheets individually if you need finer control over load order.

Text uses a fixed line-height of 4/3 (20px at the 15px root), matching Nova's designs, so components are the same height in every browser and OS. Set `--line-height` on `:root` to change it for the page and the components together.

```html
<moz-provider>
  <moz-button variant="primary" icon-start="edit">Edit</moz-button>
  <moz-icon name="settings" size="large" label="Settings"></moz-icon>
</moz-provider>
```

Importing from the package root (`import '@mozilla/lit-web-components'`) registers every component. Importing a per-component subpath pulls in only what you use.

## Theming and ambient state

Wrap your app in one `<moz-provider>`. Theming, high contrast, and theme-aware components (such as `<moz-illustration>`'s light and dark artwork) only work inside a provider.

```html
<moz-provider>
  <!-- your app -->
</moz-provider>
```

Light and dark follow the OS by default. To force a scheme for the whole page, set `data-theme` on `<html>`. The provider picks it up, so there's no need to also bind its `theme`:

```html
<html data-theme="dark">
  <!-- or "light"; leave it off to follow the OS -->
</html>
```

Set `theme` on a provider only to pin a subtree to a different scheme. Providers can nest, including inside another component's shadow root. An inner `auto` provider follows the outer one, and a provider inside a high-contrast one is high contrast too.

- `theme`: `light` | `dark` | `auto` (default; follows an outer provider, else the page's `data-theme`, else the OS).
- `contrast`: `auto` | `high`. `high` turns on the higher-contrast token set for everything inside. Set it on the provider; a `data-contrast` attribute elsewhere does nothing. High contrast also responds to the OS automatically through `@media (prefers-contrast)` and `@media (forced-colors)`.
- `locale`: BCP-47 locale, broadcast for future internationalization.

The shipped CSS has `light-dark()` pre-compiled so it works in every Firefox ESR (115 predates `light-dark()`). Three consequences:

- Use `data-theme` or `<moz-provider>` to switch schemes. Setting `color-scheme` yourself, inline or in your own stylesheet, won't switch the tokens.
- `<moz-provider>` redeclares the theme-dependent tokens on itself. So override color tokens on `:root, moz-provider`, not just `:root`, or the override won't reach inside a provider. For a provider inside a shadow root, put the override in that shadow root's styles.
- Your own `light-dark()` isn't compiled for you. In a stylesheet your bundler processes, your build may lower it, but in a Lit `` css`…` `` block nothing does, so it breaks on Firefox ESR 115. Use the tokens, which are already theme-aware, or put theme-dependent values in a processed stylesheet.

Per-component appearance is set through the token scales rather than arbitrary values (see each component's Storybook page).

## React

The React entry provides typed wrappers so props and events follow React conventions:

```jsx
import { MozButton, MozProvider } from '@mozilla/lit-web-components/react';
import '@mozilla/lit-web-components/foundation.css';

export function App() {
  return (
    <MozProvider>
      <MozButton variant="primary" onClick={save}>
        Save
      </MozButton>
    </MozProvider>
  );
}
```

## Design tokens

The tokens ship as CSS custom properties in `tokens.css` (on `:root`), and also as a typed map with resolved values:

```js
import { tokens, type TokenName } from '@mozilla/lit-web-components/tokens';
// tokens['--color-accent-primary'] === 'light-dark(#764edd, #b89cff)'
```

`tokens.css` mirrors Firefox's web export: the foundation plus the component tokens Firefox shares across widgets (`--button-*`, `--card-*`, `--input-*`, …). Tokens specific to one widget (`--toggle-*`, `--badge-*`, …) are scoped to that component's shadow root, so they don't leak into the global surface by default.

Many shared tokens alias a foundation token, and they resolve once, on `:root`. So overriding the foundation token on part of the page doesn't reach them. Override the specific token instead:

```css
/* No effect on the buttons: --button-background-color-primary resolved on :root. */
.promo {
  --color-accent-primary: green;
}

/* Works. */
.promo moz-button {
  --button-background-color-primary: green;
}
```

Overriding a foundation token on `:root` (and `moz-provider`, as in [Theming and ambient state](#theming-and-ambient-state)) still changes it everywhere.

### all-tokens.css

If, for example, you have an existing app in a previous design system, and want to attempt a blanket update without consuming these components. `all-tokens.css` re-exports the full set of tokens — foundation plus every component's tokens — on `:root`:

```js
import '@mozilla/lit-web-components/all-tokens.css';
```

It's larger than `tokens.css` and everything sits in the `@layer acorn.tokens` cascade layer, so your own unlayered CSS overrides it without a specificity fight. Theme it with `data-theme` or `<moz-provider>`, as in [Theming and ambient state](#theming-and-ambient-state). A `<moz-provider>` inside a shadow root themes the `tokens.css` set but not the extra component tokens from this file.

### Unmodified Firefox tokens

The tokens come from Firefox's [web token export](https://searchfox.org/firefox-main/source/toolkit/themes/shared/design-system/dist/web). Those files also ship exactly as Firefox publishes them, with `acorn/VENDOR.json` recording the Firefox revision:

```js
import '@mozilla/lit-web-components/acorn/acorn-tokens.css'; // same tokens as tokens.css
import '@mozilla/lit-web-components/acorn/acorn-tokens-all.css'; // same tokens as all-tokens.css
// Per-widget :host files: acorn/components/moz-<name>.tokens.css
```

They aren't compiled for older browsers: they use native `light-dark()`, so they need Firefox 120+, Chrome 123+ or Safari 17.5+, and don't work in Firefox ESR 115. They also lack the page-level `data-theme` rules and the scheme switches the components' compiled CSS reads, so don't use them with the components; import `tokens.css` or `all-tokens.css` instead. On their own, OS-driven light/dark and high contrast (`prefers-contrast`, `forced-colors`) still work.

## Package exports

| Entry                                           | Contents                                                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `@mozilla/lit-web-components`                   | All components + tokens/option maps + types                                                   |
| `@mozilla/lit-web-components/components/<name>` | A single component (e.g. `moz-button`)                                                        |
| `@mozilla/lit-web-components/foundation.css`    | Tokens + base defaults (one import)                                                           |
| `@mozilla/lit-web-components/tokens.css`        | Foundation + shared component tokens as CSS custom properties                                 |
| `@mozilla/lit-web-components/all-tokens.css`    | Every token (foundation + all component tokens) on `:root` (opt-in; larger than `tokens.css`) |
| `@mozilla/lit-web-components/base.css`          | Document defaults (font family/size, typography helpers)                                      |
| `@mozilla/lit-web-components/tokens/<name>.css` | Raw per-component `:host` token CSS (advanced; the components don't need these)               |
| `@mozilla/lit-web-components/acorn/<file>`      | Firefox's web token export, unmodified (see above)                                            |
| `@mozilla/lit-web-components/tokens`            | Typed token map + `TokenName`                                                                 |
| `@mozilla/lit-web-components/react`             | Typed React wrappers                                                                          |

A [Custom Elements Manifest](https://github.com/webcomponents/custom-elements-manifest) (`custom-elements.json`) ships for editor autocomplete and tooling.

## Examples

A live example of the components in action can be found in the [pinguino DevHub AMO rebuild](https://github.com/mozilla/addons-server/blob/master/src/pinguino). Please note this is currently a work in progress.

Runnable usage examples live in [`examples/`](./examples), served against the library source (no build step):

```sh
npm run example
```

This opens a dev server whose landing page links to each example. See [examples/README.md](./examples/README.md) for the list.

## Contributing

See [DEVELOPMENT.md](./DEVELOPMENT.md) for how to build and work on the library, and how the tokens and icons are compiled from Firefox.

## License

Licensed under the [Mozilla Public License 2.0](https://www.mozilla.org/MPL/2.0/).
