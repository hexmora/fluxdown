---
title: Quick start - Fluxdown React Ink
description: Render streaming Markdown in terminal apps with Ink Box and Text components using Fluxdown for React Ink. Get started in any Node.js CLI or TUI app.
---

# Quick start - Fluxdown React Ink {#quick-start}

Fluxdown for React Ink renders Markdown with [Ink](https://github.com/vadimdemedes/ink) `Box` and `Text` components. It builds on `@fluxdown/react-base` and shares parsing, streaming syntax repair, and the slot plugin architecture with React.

## Install

```sh
pnpm add @fluxdown/react-ink ink react
```

Use Node.js 22.18 or later in an ESM project (`"type": "module"`). Ink 6–8 uses React 19; Ink 5 uses React 18. See the [plugin matrix](./plugins/matrix.mdx) to choose between Full, Lite, and Raw.

## Display your first message

```tsx
import { Fluxdown } from '@fluxdown/react-ink';
import { render } from 'ink';

const markdown = `# Hello, Fluxdown

Make an answer **easy to read**, even while it is arriving in the terminal.`;

render(<Fluxdown style={{ paddingX: 1 }} text={markdown} />);
```

Fluxdown lays out headings, code blocks, tables, lists, blockquotes, and formulas inside an Ink `Box`. Surround it with your own CLI layout, input bar, or viewport container.

## Connect streaming text

```tsx
<Fluxdown streaming={isStreaming} text={text} />
```

Pass the full text received so far. Set `streaming` to `false` when the response finishes.

## Next steps

- [Streaming content](./streaming.md): control smoothing and terminal entrance effects.
- [Styling guide](./customization.md): customize terminal colors, borders, and layout.
- [Plugin matrix](./plugins/matrix.mdx): choose Full, Lite, or your own plugin set.
- [Side-by-side demo](../common/features/renderers.mdx): explore static and streaming output in React, Vue, Svelte, Angular, React Native, React Ink, React Lynx, Vue Lynx, Solid, Taro, and Uni App together.
