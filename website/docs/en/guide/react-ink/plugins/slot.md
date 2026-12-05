# Slot plugins - Fluxdown React Ink {#slot-plugins}

Slot plugins provide Ink components for prepared content such as code blocks, headings, lists, tables, and links. Start here for most terminal presentation changes.

## Declare and use a plugin

This example hides the code header bar while keeping the default framed code block and Prism highlighting:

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

`key` identifies the plugin, `type` selects the slot, and `Component` provides its Ink component. Add the plugin class to `slots`; Fluxdown manages its creation and cleanup.

> Import base classes and prop types from `@fluxdown/react-ink-plugins/base`. Install `@fluxdown/react-ink-plugins` first when writing custom plugins.

## Keep the defaults

`Raw` is the component supplied by the previous plugin. Render it to preserve the built-in highlighting, borders, or layout while adjusting specific props.

Several plugins can target the same slot. At the same priority, later plugins wrap earlier components through `Raw`. To replace a slot completely, return your own Ink JSX.

> `Raw` can be `null`; check it before rendering. Keep Ink's nesting rule in mind: inline slots (`Strong`, `Emphasis`, `Link`, and inline `Image` or `Tex`) must render `Text`, not `Box`.

## Choose a slot

| Slot                          | Common uses                                       |
| ----------------------------- | ------------------------------------------------- |
| `CodeBlock`                   | Adjust the code frame or hide its header bar.     |
| `CodeHeader`                  | Change the language bar or add custom indicators. |
| `CodeHighlighter`             | Provide your own terminal syntax highlighter.     |
| `Link`, `Image`               | Customize URL formatting or terminal image cues.  |
| `Heading`, `Paragraph`        | Change heading prefixes, rules, or text styles.   |
| `Table`, `List`, `Blockquote` | Customize borders, markers, and quote bars.       |
| `Tex`                         | Customize inline or display formula formatting.   |

Each slot has a corresponding prop type, such as `LinkProps` or `HeadingProps`.

To change which slot a HAST node uses, continue with [Render plugins](./render.md).
