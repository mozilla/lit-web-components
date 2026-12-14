import { createContext } from '@lit/context';

export type Contrast = 'auto' | 'high';

/** Ambient high-contrast mode, broadcast by `<moz-provider>`. */
export const contrastContext = createContext<Contrast>(
  Symbol('acorn-contrast'),
);
