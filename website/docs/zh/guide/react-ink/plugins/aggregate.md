# 综合插件 - Fluxdown React Ink {#综合插件}

综合插件使用 `IPluginItem` 将同一能力所需的 Slot、Render 与 Core 插件组织为一个对象，调用方只需传入一次即可启用整套功能。

## 声明与使用

每个列表字段都是可选的。例如把引用块的渲染规则与其 Ink 插槽组合在一起：

```tsx
import type { IPluginItem } from '@fluxdown/react-base-plugins/typings';

import { BlockquoteRenderPlugin } from '@fluxdown/react-base-plugins/plugins/blockquote';
import { Fluxdown } from '@fluxdown/react-ink';
import { BlockquoteSlotPlugin } from '@fluxdown/react-ink-plugins/plugins/blockquote';

export const QuotePlugin: IPluginItem = {
  renders: [BlockquoteRenderPlugin],
  slots: [BlockquoteSlotPlugin],
};

type MessageProps = {
  text: string;
};

export function Message({ text }: MessageProps) {
  return <Fluxdown plugins={QuotePlugin} text={text} />;
}
```

> 从 `@fluxdown/react-base-plugins/typings` 导入 `IPluginItem`。

你也可以同时加入 `remarks`、`rehypes`、`repairs` 与 `mappers`。编写 React Ink 插件时继承 `BaseSlotPlugin` 或 `BaseReactRenderPlugin`，见 [Slot 插件](./slot.md) 和 [Render 插件](./render.md)。

## 继承与配置

`pluginExtends` 接收两个或多个综合插件并返回新的 `IPluginItem`。把基础插件放第一位，再附加覆写。例如基于 `CodePlugin` 派生一个隐藏代码标题栏的插件：

```tsx
import { FluxdownLite } from '@fluxdown/react-ink/lite';
import { pluginExtends } from '@fluxdown/react-ink-plugins/base';
import {
  CodeHeaderSlotPlugin,
  CodePlugin,
} from '@fluxdown/react-ink-plugins/plugins/code';

export const CompactCodePlugin = /*#__PURE__*/ pluginExtends(CodePlugin, {
  slots: [CodeHeaderSlotPlugin],
  config: {
    'slot-code-header': { disabled: true },
  },
});

type MessageProps = {
  text: string;
};

export function Message({ text }: MessageProps) {
  return <FluxdownLite plugins={CompactCodePlugin} text={text} />;
}
```

> 从 `@fluxdown/react-ink-plugins/base` 导入 `pluginExtends`。

`config` 仅匹配同一对象内列出的插件 `key`。同优先级下，后声明的 Render 插件优先匹配，后声明的 Slot 插件通过 `Raw` 包裹之前的组件。
