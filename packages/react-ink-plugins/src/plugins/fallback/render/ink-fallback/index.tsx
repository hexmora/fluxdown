import type { IPluggableConfig } from '@fluxdown/types';

import { last } from '@fluxdown/utils';

import type { ReactRenderParams } from '../../../../base';

import {
  BaseReactRenderPlugin,
  BLOCK_TAG_NAMES,
  createTypeOfSlot,
  InlineRenderer,
  isHastElement,
  renderInkChildren,
} from '../../../../base';

const Element = /*#__PURE__*/ createTypeOfSlot('Element');

const STRUCTURAL_TAGS = ['blockquote', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol'];

const DIRECT_TEXT_WRAP_TAGS = ['blockquote'];

declare global {
  interface RenderConfigs {
    'render-ink-fallback': IPluggableConfig<void>;
  }
}

export class InkFallbackRenderPlugin extends BaseReactRenderPlugin {
  static readonly key = 'render-ink-fallback';

  readonly config = { priority: Infinity };

  match() {
    return true;
  }

  render({ getProps, node, parents, render, renderChildren }: ReactRenderParams) {
    if (node.type === 'text') {
      const parent = last(parents);

      if (
        parent &&
        isHastElement(parent) &&
        parent.tagName === 'span' &&
        parent.properties.dataFluxdownScale === 'char'
      ) {
        return node.value;
      }

      const structural =
        parent?.type === 'root' ||
        (parent && isHastElement(parent) && STRUCTURAL_TAGS.includes(parent.tagName));

      if (structural && node.value.trim() === '') {
        return null;
      }

      if (
        parent?.type === 'root' ||
        (parent && isHastElement(parent) && DIRECT_TEXT_WRAP_TAGS.includes(parent.tagName))
      ) {
        return <InlineRenderer>{node.value}</InlineRenderer>;
      }

      return node.value;
    }

    if (node.type !== 'element') {
      return null;
    }

    const children = BLOCK_TAG_NAMES.includes(node.tagName)
      ? renderInkChildren(node.children, render)
      : renderChildren(node);

    return (
      <Element {...getProps(node)} tagName={node.tagName}>
        {children}
      </Element>
    );
  }
}
