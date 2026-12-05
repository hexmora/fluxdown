---
title: 快速开始 - Fluxdown React Ink
description: 在 Node.js 终端应用中使用 Fluxdown React Ink，以 Ink Box 与 Text 组件渲染流式 Markdown，支持语法修复、代码高亮和终端动效。
---

# 快速开始 - Fluxdown React Ink {#快速开始}

React Ink 版把 Markdown 渲染成 [Ink](https://github.com/vadimdemedes/ink) 的 `Box` 和 `Text` 终端组件。它基于 `@fluxdown/react-base`，沿用 React 版的解析、流式修复和插槽插件机制。

## 安装

```sh
pnpm add @fluxdown/react-ink ink react
```

项目需要 Node.js 22.18 或更新版本，并使用 ESM 模块（`"type": "module"`）。Ink 6–8 搭配 React 19，Ink 5 搭配 React 18。组件规格见[插件矩阵](./plugins/matrix.mdx)。

## 显示第一段内容

```tsx
import { Fluxdown } from '@fluxdown/react-ink';
import { render } from 'ink';

const markdown = `# 你好，Fluxdown

让正在终端里生成的内容，也能**轻松阅读**。`;

render(<Fluxdown style={{ paddingX: 1 }} text={markdown} />);
```

组件在 Ink `Box` 内完成标题、代码块、表格、列表、引用和公式排版，可直接嵌入你的 CLI 布局、对话消息列表或视口容器中。

## 接入流式文本

```tsx
<Fluxdown streaming={isStreaming} text={text} />
```

`text` 始终传入截至目前收到的完整内容。请求结束时，将 `streaming` 设为 `false`。

## 下一步

- [流式内容](./streaming.md)：控制平滑输出与终端入场效果。
- [样式指南](./customization.md)：调整终端配色、边框与布局。
- [插件矩阵](./plugins/matrix.mdx)：选择 Full、Lite 或自己组装。
- [横向演示](../common/features/renderers.mdx)：同时查看 React、Vue、Svelte、Angular、React Native、React Ink、React Lynx、Vue Lynx、Solid、Taro 和 Uni App 的静态与流式表现。
