---
title: 流式渲染 - Fluxdown React Ink
description: 在 React Ink 终端应用中用 Fluxdown 渲染流式 Markdown，接入完整消息文本、配置终端动画效果，并处理完成或取消状态。
---

# 流式渲染 - Fluxdown React Ink {#流式内容}

React Ink 与 React 共用同一套流式处理。把累积文本传给 `text`，用请求状态控制 `streaming`：

```tsx
import { Fluxdown } from '@fluxdown/react-ink';

type MessageProps = {
  text: string;
  pending: boolean;
};

export function Message({ text, pending }: MessageProps) {
  return <Fluxdown streaming={pending} text={text} />;
}
```

不要把最后一个片段单独传给 `text`。如果数据源提供增量片段，先在应用中把它们拼接起来。

## 平滑输出与动画

`streaming` 为 `true` 时，默认开启末尾修复、平滑输出和 `scale` 效果。由于 Node.js 终端没有 `requestAnimationFrame`，Fluxdown 会自动切换到定时时钟驱动平滑输出。传对象可以分别调整：

```tsx
<Fluxdown
  streaming={
    pending && {
      repairEnding: true,
      smooth: true,
      effect: 'shad',
    }
  }
  text={text}
/>
```

终端插槽支持 `scale`、`shad`、`chunk` 和 `suffix`。时钟、弹簧参数和效果组合沿用[通用流式配置](../react/configuration.md#streaming)。

- `scale`：新到达的字符从背景色调经主题强调色平滑亮起至正文颜色。
- `shad`：末尾字符向终端背景色平滑渐变淡出。
- `chunk`：每次收到的文本片段整体淡入至正常对比度。
- `suffix`：在末尾显示呼吸闪烁的块状光标（`▌`）或圆点（`●`）。

## 完成与取消

请求完成、取消或出错后，将 `streaming` 设为 `false`。组件会立即显示全部内容、清理末尾效果并停止动画定时器，确保 CLI 进程可以干净退出。

[横向演示](../common/features/renderers.mdx)：同时查看 React、Vue、Svelte、Angular、React Native、React Ink、React Lynx、Vue Lynx、Solid、Taro 和 Uni App 的静态与流式表现。
