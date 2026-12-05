# Composite plugins - Fluxdown React Ink {#composite-plugins}

A composite plugin uses `IPluginItem` to group the slot, render, and Core plugins needed for one feature. Pass one object to enable the whole feature.

## Declare and use a plugin

Every list is optional. For example, combine blockquote rendering with its Ink slot:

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

> Import `IPluginItem` from `@fluxdown/react-base-plugins/typings`.

You can also add `remarks`, `rehypes`, `repairs`, and `mappers`. Extend `BaseSlotPlugin` or `BaseReactRenderPlugin` when writing React Ink plugins; see [Slot plugins](./slot.md) and [Render plugins](./render.md).

## Derive and configure a plugin

`pluginExtends` accepts two or more composite plugins and returns an `IPluginItem`. Pass the base plugin first, then add overrides. For example, derive a plugin that hides the code header bar:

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

> Import `pluginExtends` from `@fluxdown/react-ink-plugins/base`.

`config` applies only to plugins listed in the same object, matched by their `key`. At the same `priority`, later render plugins match first and later slot plugins wrap earlier components through `Raw`.
