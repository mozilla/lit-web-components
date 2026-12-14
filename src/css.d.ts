// vite-plugin-lit-css (litcss.ts) turns component `.css` imports into Lit
// CSSResults. Document-level globals are side-effect imports instead.
declare module '*.css' {
  import type { CSSResult } from 'lit';
  const styles: CSSResult;
  export default styles;
}
