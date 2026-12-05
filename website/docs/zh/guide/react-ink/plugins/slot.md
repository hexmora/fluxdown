# Slot 插件 - Fluxdown React Ink {#slot-插件}

Slot 插件提供 Ink 组件来渲染代码块、标题、列表、表格、链接等已处理好的内容。大多数终端呈现定制从这里开始。

## 声明与使用

下面的示例隐藏代码块顶部的语言栏，同时保留默认的圆角边框和 Prism 语法高亮：

```tsx
import type { CodeBlockProps } from '@fluxdown/react-ink-plugins/base';

import { Fluxdown } from '@fluxdown/react-ink';
import { BaseSlotPlugin } from '@fluxdown/react-ink-plugins/base';

function CompactCodeBlock({ Raw, ...props }: CodeBlockProps) {
  return Raw ? <Raw {...props} showHeader={false} /> : null;
}

class CompactCodeBlockPlugin extends BaseSlotPlugin<'CodeBlock'> {
  static readonly key = 'compact-code-block';

  readonly type = 'CodeBlock';

  readonly Component = CompactCodeBlock;
}

type MessageProps = {
  text: string;
};

export function Message({ text }: MessageProps) {
  return <Fluxdown plugins={{ slots: [CompactCodeBlockPlugin] }} text={text} />;
}
```

`key` 标识插件，`type` 指定目标插槽，`Component` 提供渲染组件。将插件类传入 `slots` 即可，实例的创建与清理均由 Fluxdown 管理。

> 从 `@fluxdown/react-ink-plugins/base` 导入基类与属性类型。编写自定义插件前需先安装 `@fluxdown/react-ink-plugins`。

## 复用默认实现

`Raw` 是前一个插件提供的组件。渲染 `Raw` 可以保留默认高亮、边框与排版，同时按需覆盖部分属性。

多个插件可以指向同一个插槽。同优先级下，后注册的插件通过 `Raw` 包裹前一个组件；若需完全替换，直接返回自己的 Ink JSX。

> `Raw` 可能为 `null`，渲染前请先判空。同时请遵循 Ink 的嵌套约束：行内插槽（`Strong`、`Emphasis`、`Link` 及行内 `Image`、`Tex`）必须返回 `Text`，不能嵌套 `Box`。

## 可用插槽

| 插槽                          | 常见用途                             |
| ----------------------------- | ------------------------------------ |
| `CodeBlock`                   | 调整代码块外框或隐藏头部栏。         |
| `CodeHeader`                  | 定制语言标签或添加自定义标识。       |
| `CodeHighlighter`             | 替换为自定义终端代码高亮器。         |
| `Link`、`Image`               | 定制链接格式或终端图片占位样式。     |
| `Heading`、`Paragraph`        | 调整标题前缀、分割线或段落文本样式。 |
| `Table`、`List`、`Blockquote` | 定制表格边框、列表符号与引用竖线。   |
| `Tex`                         | 定制行内或块级公式呈现。             |

每个插槽都有对应的属性类型，例如 `LinkProps` 或 `HeadingProps`。

需要改变 HAST 节点对应的插槽时，继续阅读 [Render 插件](./render.md)。
