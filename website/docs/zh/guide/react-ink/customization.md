# 样式指南 - Fluxdown React Ink {#样式指南}

React Ink 使用 Ink `Box` 布局属性与终端颜色 Token 控制样式。外层容器用 `style`，内容配色、边框风格和语法高亮用 `theme`。

## 布局

`style` 接收不含 `children` 的 Ink `BoxProps`，支持 `width`、`paddingX`、`paddingY`、`marginBottom`、`borderStyle`、`borderColor` 等属性：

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

## 深色与浅色主题

React Ink 默认使用 `'dark'` 主题以贴合常见深色终端，也可以切换为 `'light'`：

```tsx
<Fluxdown theme="light" text={text} />
```

## 覆写 Token

传入预设名、基于 `'dark'` 的局部覆写，或 `[预设名, 覆写对象]`。颜色支持十六进制（`#82d8cf`）或 Chalk/ANSI 颜色名（`cyan`、`yellow`），间距单位为终端行列数。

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

> 从 `@fluxdown/react-ink-plugins/typings` 或 `@fluxdown/react-ink` 导入 `Theme`、`ThemeTokens` 和 `PartialThemeConfig`。

只需覆写颜色、标题、段落、代码边框、引用、表格、高亮配色或间距，无需复制整份主题。

需要替换代码标题栏、链接、图片或公式呈现时，使用 [Slot 插件](./plugins/slot.md)。使用[位置补丁](../common/patches.mdx)往段落内部插入内容时，请返回 Ink `Text` 组件。
