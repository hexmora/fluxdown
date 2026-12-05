# Render 插件 - Fluxdown React Ink {#render-插件}

Render 插件负责把 HAST 节点转换为插槽元素，决定哪些节点走哪个插槽以及传入哪些属性；具体的 Ink 组件仍由 Slot 插件提供。

## 声明与使用

下面的示例把以 “Note:” 开头的普通段落交给 `Blockquote` 插槽渲染，其余段落保持不变：

```tsx
import type {
  ReactRenderMatchParams,
  ReactRenderParams,
} from '@fluxdown/react-ink-plugins/base';

import { Fluxdown } from '@fluxdown/react-ink';
import {
  BaseReactRenderPlugin,
  createTypeOfSlot,
  isElementWithTag,
} from '@fluxdown/react-ink-plugins/base';

const Blockquote = createTypeOfSlot('Blockquote');

class NoteRenderPlugin extends BaseReactRenderPlugin {
  static readonly key = 'render-note';

  match({ node }: ReactRenderMatchParams) {
    if (!isElementWithTag(node, 'p')) {
      return false;
    }

    const first = node.children[0];

    return first?.type === 'text' && first.value.startsWith('Note:');
  }

  render({ node, parents, render, renderChildren }: ReactRenderParams) {
    if (!isElementWithTag(node, 'p')) {
      return null;
    }

    return (
      <Blockquote current={node} parents={parents} render={render}>
        {renderChildren(node)}
      </Blockquote>
    );
  }
}

export function Note() {
  return (
    <Fluxdown
      plugins={{ renders: [NoteRenderPlugin] }}
      text="Note: Save your changes."
    />
  );
}
```

`match` 筛选目标节点，`render` 将内容交给插槽。`renderChildren` 负责渲染子节点，`current`、`parents` 与 `render` 保留插槽所需的上下文。

`priority` 数值越小越先匹配；同优先级下，后传入的 Render 插件优先匹配，未命中时继续回退到默认预设。

> 此示例需要安装 `pnpm add @fluxdown/react-ink-plugins`。

仅需调整组件外观时优先使用 [Slot 插件](./slot.md)；若需在渲染前修改 HAST，见 [Rehype 插件](../../core/plugins/rehype.mdx)。
