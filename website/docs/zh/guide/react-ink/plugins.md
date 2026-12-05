# 使用与编写插件 - Fluxdown React Ink {#使用与编写插件}

插件作用于内容处理的不同阶段。调整终端组件外观优先使用 Slot 插件；需要改变节点映射到哪个插槽时使用 Render 插件；解析、修复与流式转换由 Core 插件负责。

流式视觉效果可以直接传给 [`streaming.effect`](../react/configuration.md#streamingeffect)，与 `plugins.mappers` 使用相同的配置格式，无需额外打包插件。

| 类型     | 用途                                        | 文档                                      |
| -------- | ------------------------------------------- | ----------------------------------------- |
| `slot`   | 使用 Ink `Box` 与 `Text` 渲染插槽组件。     | [Slot 插件](./plugins/slot.md)            |
| `render` | 将 HAST 节点转换为插槽元素。                | [Render 插件](./plugins/render.md)        |
| `mapper` | 响应式变换 HAST，控制内容显现方式。         | [Mapper 插件](../core/plugins/mapper.mdx) |
| `remark` | 解析 Markdown 语法。                        | [Remark 插件](../core/plugins/remark.mdx) |
| `rehype` | 进一步处理 HAST。                           | [Rehype 插件](../core/plugins/rehype.mdx) |
| `repair` | 处理 Markdown AST，修复尚未闭合的流式语法。 | [Repair 插件](../core/plugins/repair.mdx) |

## 使用单个插件包

`plugins` 接收一个 `IPluginItem` 或其数组，可组合 `slots`、`renders`、`remarks`、`rehypes`、`repairs` 与 `mappers`。

> 从 `@fluxdown/react-base-plugins/typings` 导入 `IPluginItem` 类型。

```tsx
import { Fluxdown } from '@fluxdown/react-ink';
import { CodeShikiPlugin } from '@fluxdown/react-ink-plugins/plugins/code-shiki';

type MessageProps = {
  text: string;
};

export function Message({ text }: MessageProps) {
  return <Fluxdown plugins={CodeShikiPlugin} text={text} />;
}
```

## 组合多个插件包

通过数组传入多个插件包。同优先级下，后传入的 Render 插件优先匹配，后传入的 Slot 插件通过 `Raw` 包裹之前的组件：

```tsx
import { Fluxdown } from '@fluxdown/react-ink';

import { CalloutPlugin } from './plugins/callout';
import { FooterPlugin } from './plugins/footer';

type MessageProps = {
  text: string;
};

export function Message({ text }: MessageProps) {
  return <Fluxdown plugins={[CalloutPlugin, FooterPlugin]} text={text} />;
}
```

## 配置预设插件

列出要配置的预设插件，并在 `config` 中以插件的 `key` 作为键传入选项。例如在图片地址尚未流式生成完成时先隐藏图片：

```tsx
import { IncompleteImageRepairPlugin } from '@fluxdown/core-plugins/plugins/repair/incomplete-image';
import { Fluxdown } from '@fluxdown/react-ink';

type MessageProps = {
  text: string;
};

export function Message({ text }: MessageProps) {
  return (
    <Fluxdown
      plugins={{
        repairs: [IncompleteImageRepairPlugin],
        config: {
          'repair-incomplete-image': { strategy: 'discard' },
        },
      }}
      streaming
      text={text}
    />
  );
}
```

> 此示例需要安装 `pnpm add @fluxdown/core-plugins`。默认策略为 `placeholder`，显示占位内容。

`config` 仅作用于同一插件包中列出的插件，其余预设保持不变。内置插件列表见[插件矩阵](./plugins/matrix.mdx)，解析与映射插件见 [Core 插件指南](../core/plugins.md)，完整属性见[自定义配置](./configuration.md)。
