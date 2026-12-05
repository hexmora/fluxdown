# Styling guide - Fluxdown React Ink {#styling-guide}

React Ink styles content with Ink `Box` layout props and terminal color tokens. Use `style` for the outer container and `theme` for content colors, borders, and syntax highlighting.

## Layout

`style` accepts Ink `BoxProps` (excluding `children`), including `width`, `paddingX`, `paddingY`, `marginBottom`, `borderStyle`, and `borderColor`:

```tsx
import { Fluxdown } from '@fluxdown/react-ink';

<Fluxdown
  style={{
    width: 80,
    paddingX: 2,
    paddingY: 1,
    borderStyle: 'round',
    borderColor: '#3c3e42',
  }}
  text={text}
/>;
```

## Dark and light themes

React Ink defaults to `'dark'` to fit standard terminal backgrounds. Switch to `'light'` when targeting light terminal themes:

```tsx
<Fluxdown theme="light" text={text} />
```

## Override tokens

Pass a preset name, partial overrides of `'dark'`, or `[preset, overrides]`. Colors accept hex strings (`#82d8cf`) or Chalk/ANSI color names (`cyan`, `yellow`). Spacing values use terminal columns and rows.

```tsx
<Fluxdown
  theme={[
    'dark',
    {
      tokens: {
        colors: { accent: '#82d8cf' },
        code: { borderStyle: 'single', paddingX: 2 },
        heading: { h1: { prefix: '# ', divider: false } },
      },
    },
  ]}
  text={text}
/>
```

> Import `Theme`, `ThemeTokens`, and `PartialThemeConfig` from `@fluxdown/react-ink-plugins/typings` (or `@fluxdown/react-ink`).

Override colors, headings, paragraphs, code frames, blockquotes, tables, syntax colors, or spacing without copying the whole theme.

Use a [slot plugin](./plugins/slot.md) to replace code headers, links, images, or formulas. When adding [position patches](../common/patches.mdx), return Ink `Text` components for content inserted inside a paragraph.
