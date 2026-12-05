# Render plugins - Fluxdown React Ink {#render-plugins}

Render plugins turn HAST nodes into slots. They choose which nodes use each slot and what props to pass along; slot plugins still supply the Ink components.

## Declare and use a plugin

This example routes paragraphs starting with “Note:” to the `Blockquote` slot, leaving other paragraphs unchanged:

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

`match` selects nodes, and `render` passes their content to a slot. `renderChildren` renders child nodes; `current`, `parents`, and `render` preserve the context the slot needs.

Lower `priority` values match first. With equal priorities, later render plugins match first, so this custom plugin takes precedence over the preset. Presets continue to handle unmatched nodes.

> This example requires `pnpm add @fluxdown/react-ink-plugins`.

For component or style changes, use a [slot plugin](./slot.md). To modify HAST before rendering, use a [rehype plugin](../../core/plugins/rehype.mdx).
