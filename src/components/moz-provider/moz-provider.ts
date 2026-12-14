import { consume, provide } from '@lit/context';
import { html, LitElement, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { type Contrast, contrastContext } from '../../context/contrast-context';
import { localeContext } from '../../context/locale-context';
import { type Theme, themeContext } from '../../context/theme-context';
import tokens from '../../generated/provider-tokens.css';
import styles from './moz-provider.css';

const themeOf = (root: HTMLElement): Theme => {
  const theme = root.dataset.theme;
  return theme === 'light' || theme === 'dark' ? theme : 'auto';
};

/**
 * Provides theme, locale, and high contrast to descendant Acorn components and
 * themes its subtree. Wrap an app or a subtree in it; the components rely on
 * it.
 *
 * @slot - descendant content that receives the provided context.
 */
export class MozProvider extends LitElement {
  static styles = [tokens, styles];

  /**
   * Color theme (`light`, `dark`, or `auto`); also drives `color-scheme`.
   * `auto` inherits an outer provider's theme or the page's `data-theme`, else
   * follows the OS.
   */
  @property({ type: String, reflect: true })
  theme: Theme = 'auto';

  /** BCP-47 locale broadcast to descendants (reserved for future i18n). */
  @provide({ context: localeContext })
  @property({ type: String })
  locale = 'en-US';

  /**
   * App-driven high contrast (`auto` or `high`), independent of the OS media
   * queries. A provider nested inside a high-contrast one is high contrast too.
   */
  @property({ type: String })
  contrast: Contrast = 'auto';

  @consume({ context: themeContext, subscribe: true })
  private outerTheme?: Theme;

  @consume({ context: contrastContext, subscribe: true })
  private outerContrast?: Contrast;

  @state() private pageTheme: Theme = 'auto';

  @provide({ context: themeContext })
  protected resolvedTheme: Theme = 'auto';

  @provide({ context: contrastContext })
  protected resolvedContrast: Contrast = 'auto';

  #pageObserver?: MutationObserver;

  connectedCallback(): void {
    super.connectedCallback();
    const readPage = () => {
      this.pageTheme = themeOf(this.ownerDocument.documentElement);
    };
    readPage();
    this.#pageObserver ??= new MutationObserver(readPage);
    this.#pageObserver.observe(this.ownerDocument.documentElement, {
      attributeFilter: ['data-theme'],
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#pageObserver?.disconnect();
    // @lit/context keeps the last value on disconnect, and nothing answers if
    // this reconnects outside any provider, so a moved provider would keep its
    // old parent's theme and contrast. Reconnecting under one re-provides them.
    this.outerTheme = undefined;
    this.outerContrast = undefined;
    this.requestUpdate();
  }

  protected willUpdate(_changed: PropertyValues<this>) {
    const concrete = (theme?: Theme) =>
      theme && theme !== 'auto' ? theme : undefined;
    this.resolvedTheme =
      concrete(this.theme) ?? concrete(this.outerTheme) ?? this.pageTheme;
    this.resolvedContrast =
      this.contrast === 'high' || this.outerContrast === 'high'
        ? 'high'
        : 'auto';
  }

  protected override update(changed: PropertyValues<this>) {
    // Reflects the resolved value, not `contrast`, so a nested provider's own
    // token redeclarations stay high contrast too.
    if (this.resolvedContrast === 'high') {
      this.setAttribute('data-contrast', 'high');
    } else {
      this.removeAttribute('data-contrast');
    }
    super.update(changed);
  }

  render() {
    return html`<slot></slot>`;
  }
}

if (!customElements.get('moz-provider')) {
  customElements.define('moz-provider', MozProvider);
}

declare global {
  interface HTMLElementTagNameMap {
    'moz-provider': MozProvider;
  }
}
