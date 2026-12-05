# Using and writing plugins - Fluxdown React Ink {#using-and-writing-plugins}

Plugins work at different stages of content processing. Start with slots to customize terminal components, or use render plugins to decide which slots HAST nodes use. Core plugins handle parsing, repairs, and streaming transformations.

For a streaming visual effect, pass a mapper directly through [`streaming.effect`](../react/configuration.md#streamingeffect). It accepts the same mapper and options as `plugins.mappers`, without requiring a plugin pack.

| Type     | Purpose                                                        | Guide                                        |
| -------- | -------------------------------------------------------------- | -------------------------------------------- |
| `slot`   | Render slots with Ink `Box` and `Text` components.             | [Slot plugins](./plugins/slot.md)            |
| `render` | Render HAST into slots.                                        | [Render plugins](./plugins/render.md)        |
| `mapper` | Reactively map HAST to control how content appears.            | [Mapper plugins](../core/plugins/mapper.mdx) |
| `remark` | Parse Markdown syntax.                                         | [Remark plugins](../core/plugins/remark.mdx) |
| `rehype` | Further process HAST.                                          | [Rehype plugins](../core/plugins/rehype.mdx) |
| `repair` | Further process the Markdown AST to repair unfinished content. | [Repair plugins](../core/plugins/repair.mdx) |

## Use one plugin pack

`plugins` accepts an `IPluginItem` or an array of them. A plugin pack can contain several lists: `slots`, `renders`, `remarks`, `rehypes`, `repairs`, and `mappers`.

> Import the `IPluginItem` type from `@fluxdown/react-base-plugins/typings`.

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

## Combine plugin packs

Pass plugin packs to `Fluxdown` in an array. At the same priority, later render plugins match first, and later slot plugins wrap earlier components through `Raw`:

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

## Configure presets

List the preset you want to configure, then supply its options in `config`, keyed by the plugin's `key`. For example, discard unfinished images while their URL is still streaming:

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

> This example requires `pnpm add @fluxdown/core-plugins`. The default image strategy is `placeholder`, which displays placeholder content.

`config` applies to the plugins listed in the same pack. Other presets remain in place. See [Plugin matrix](./plugins/matrix.mdx) for built-in React Ink plugins, and the [Core plugin guides](../core/plugins.md) for parsing and mapping presets. See [Configuration](./configuration.md) for the full prop reference.
