import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../moz-button/moz-button';
import './moz-provider';
import type { MozButton } from '../moz-button/moz-button';
import type { MozProvider } from './moz-provider';

const meta: Meta = {
  title: 'Foundation/Provider',
  component: 'moz-provider',
};

export default meta;
type Story = StoryObj;

// System-color fallbacks keep the demo a valid contrast pair even before the
// token stylesheet is loaded, so these behavior stories also pass the a11y run.
const surface = `
  background-color: var(--background-color-canvas, Canvas);
  padding: 1rem;
  border-radius: var(--border-radius-medium, 8px);
`;

// Custom properties read back as text, so resolve the expected value through a
// real background to compare like with like.
const resolved = (value: string) => {
  const probe = document.createElement('div');
  probe.style.backgroundColor = value;
  document.body.append(probe);
  const color = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return color;
};

const canvasOf = (root: HTMLElement) =>
  getComputedStyle(root.querySelector<HTMLElement>('.surface')!)
    .backgroundColor;

export const Dark: Story = {
  render: () => html`
    <moz-provider class="subject" theme="dark">
      <div class="surface" style=${surface}>Dark theme subtree</div>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const provider = canvasElement.querySelector<MozProvider>(
      'moz-provider.subject',
    )!;
    await provider.updateComplete;
    // Storybook's decorator wraps every story in its own provider, so this also
    // covers a nested provider overriding an outer one.
    expect(getComputedStyle(provider).colorScheme).toBe('dark');
    expect(canvasOf(canvasElement)).toBe(resolved('var(--color-gray-85)'));
  },
};

export const Light: Story = {
  render: () => html`
    <moz-provider class="subject" theme="light">
      <div class="surface" style=${surface}>Light theme subtree</div>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const provider = canvasElement.querySelector<MozProvider>(
      'moz-provider.subject',
    )!;
    await provider.updateComplete;
    expect(getComputedStyle(provider).colorScheme).toBe('light');
    expect(canvasOf(canvasElement)).toBe(resolved('var(--color-gray-05)'));
  },
};

export const HighContrast: Story = {
  render: () => html`
    <moz-provider class="subject" contrast="high">
      <moz-button variant="primary">High contrast</moz-button>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const provider = canvasElement.querySelector<MozProvider>(
      'moz-provider.subject',
    )!;
    const button = canvasElement.querySelector<MozButton>('moz-button')!;
    await provider.updateComplete;
    // The button consumes contrast via context and reflects it a tick later.
    for (
      let i = 0;
      i < 50 && button.getAttribute('data-contrast') !== 'high';
      i++
    ) {
      await new Promise((r) => setTimeout(r, 20));
    }
    // The provider tags its own subtree...
    expect(provider.getAttribute('data-contrast')).toBe('high');
    // ...and each consuming component reflects it onto its own host so its
    // :host([data-contrast='high']) token overrides win.
    expect(button.getAttribute('data-contrast')).toBe('high');
  },
};

export const AutoInheritsPageTheme: Story = {
  render: () => html`
    <moz-provider class="subject" theme="auto">
      <div class="surface" style=${surface}>Follows the page's data-theme</div>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const provider = canvasElement.querySelector<MozProvider>(
      'moz-provider.subject',
    )!;
    await provider.updateComplete;
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(canvasOf(canvasElement)).toBe(resolved('var(--color-gray-85)'));
    } finally {
      delete document.documentElement.dataset.theme;
    }
  },
};

export const DarkInsideHighContrast: Story = {
  render: () => html`
    <moz-provider contrast="high">
      <moz-provider class="subject" theme="dark">
        <div class="surface" style=${surface}>Dark, high-contrast subtree</div>
      </moz-provider>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const provider = canvasElement.querySelector<MozProvider>(
      'moz-provider.subject',
    )!;
    await provider.updateComplete;
    // High contrast must survive the inner provider's theme redeclarations.
    expect(canvasOf(canvasElement)).toBe(resolved('#000'));
  },
};
