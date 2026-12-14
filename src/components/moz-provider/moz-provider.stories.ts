import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';
import '../moz-button/moz-button';
import '../moz-illustration/moz-illustration';
import '../moz-status-dot/moz-status-dot';
import './moz-provider';
import type { MozButton } from '../moz-button/moz-button';
import type { MozIllustration } from '../moz-illustration/moz-illustration';
import type { MozProvider } from './moz-provider';

const meta: Meta = {
  title: 'Foundation/Provider',
  component: 'moz-provider',
};

export default meta;
type Story = StoryObj;

const surface = `
  background-color: var(--background-color-canvas);
  padding: 1rem;
  border-radius: var(--border-radius-medium);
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
    await button.updateComplete;
    expect(provider.getAttribute('data-contrast')).toBe('high');
    expect(button.getAttribute('data-contrast')).toBe('high');
  },
};

export const AutoInheritsPageTheme: Story = {
  // The page theme only applies when Storybook's wrapping provider is auto.
  globals: { theme: 'auto' },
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

const artOf = async (illustration: MozIllustration) => {
  await illustration.updateComplete;
  return illustration.shadowRoot?.querySelector('svg')?.outerHTML;
};

export const IllustrationsFollowResolvedTheme: Story = {
  // The page theme only applies when Storybook's wrapping provider is auto.
  globals: { theme: 'auto' },
  tags: ['!dev', '!autodocs'],
  render: () => html`
    <moz-provider theme="dark">
      <moz-illustration class="reference" name="kit-devices-sync"></moz-illustration>
      <moz-provider theme="auto">
        <moz-illustration class="nested" name="kit-devices-sync"></moz-illustration>
      </moz-provider>
    </moz-provider>
    <moz-provider theme="auto">
      <moz-illustration class="page" name="kit-devices-sync"></moz-illustration>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const [reference, nested, page] = ['reference', 'nested', 'page'].map(
      (c) => canvasElement.querySelector<MozIllustration>(`.${c}`)!,
    );
    const dark = await artOf(reference);
    expect(dark).toBeTruthy();
    // An auto provider inside a dark one passes dark on, not auto.
    expect(await artOf(nested)).toBe(dark);
    // With no outer theme, auto picks up the page's data-theme.
    document.documentElement.dataset.theme = 'dark';
    try {
      await new Promise((r) => setTimeout(r));
      expect(await artOf(page)).toBe(dark);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  },
};

const shadowed = (canvas: HTMLElement, markup: string) => {
  const host = canvas.querySelector<HTMLElement>('.shadow-host')!;
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  root.innerHTML = markup;
  return root;
};

export const ThemeInsideShadowRoot: Story = {
  tags: ['!dev', '!autodocs'],
  render: () => html`<div class="shadow-host"></div>`,
  play: async ({ canvasElement }) => {
    const root = shadowed(
      canvasElement,
      `<moz-provider theme="dark">
        <div class="surface" style="${surface}">Dark, in a shadow root</div>
      </moz-provider>`,
    );
    await root.querySelector<MozProvider>('moz-provider')!.updateComplete;
    expect(canvasOf(root as unknown as HTMLElement)).toBe(
      resolved('var(--color-gray-85)'),
    );
  },
};

export const HighContrastInsideShadowRoot: Story = {
  tags: ['!dev', '!autodocs'],
  render: () => html`<div class="shadow-host"></div>`,
  play: async ({ canvasElement }) => {
    const root = shadowed(
      canvasElement,
      `<moz-provider theme="light" contrast="high">
        <div class="surface" style="${surface}">High contrast, in a shadow root</div>
        <moz-button class="high">High contrast</moz-button>
      </moz-provider>
      <moz-provider theme="light">
        <moz-button class="normal">Normal contrast</moz-button>
      </moz-provider>`,
    );
    const [high, normal] = [...root.querySelectorAll<MozButton>('moz-button')];
    await Promise.all([high.updateComplete, normal.updateComplete]);
    // Foundation tokens switch too, not just components with their own
    // :host([data-contrast]) overrides.
    expect(canvasOf(root as unknown as HTMLElement)).toBe(resolved('#fff'));
    // High contrast gives the button a border in its text colour.
    const border = (button: MozButton) => {
      const inner = getComputedStyle(
        button.shadowRoot!.querySelector('button')!,
      );
      return [inner.borderTopColor, inner.color];
    };
    const [highBorder, highText] = border(high);
    const [normalBorder, normalText] = border(normal);
    expect(highBorder).toBe(highText);
    expect(normalBorder).not.toBe(normalText);
  },
};

export const ContrastSurvivesUpdatedOverride: Story = {
  tags: ['!dev', '!autodocs'],
  render: () => html`
    <moz-provider contrast="high">
      <moz-status-dot type="success"></moz-status-dot>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const dot = canvasElement.querySelector('moz-status-dot')!;
    await dot.updateComplete;
    // moz-status-dot overrides updated() without calling super.
    expect(dot.getAttribute('data-contrast')).toBe('high');
  },
};

export const MovedProviderDropsOuterState: Story = {
  tags: ['!dev', '!autodocs'],
  render: () => html`
    <moz-provider contrast="high">
      <moz-provider class="subject"></moz-provider>
    </moz-provider>
  `,
  play: async ({ canvasElement }) => {
    const subject = canvasElement.querySelector<MozProvider>(
      'moz-provider.subject',
    )!;
    await subject.updateComplete;
    expect(subject.getAttribute('data-contrast')).toBe('high');
    // Storybook's own wrapping provider is still an ancestor here, so move
    // the subject out of every provider.
    const detached = document.createElement('div');
    document.body.append(detached);
    try {
      detached.append(subject);
      await subject.updateComplete;
      expect(subject.getAttribute('data-contrast')).toBeNull();
    } finally {
      detached.remove();
    }
  },
};
