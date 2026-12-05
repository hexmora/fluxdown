import type { ElementContent } from 'hast';
import type { ReactNode } from 'react';

import { Fragment } from 'react';

import { InheritedText } from '../components';
import { useTheme } from '../theme';
import { isBlockMathNode } from './hast';

export const BLOCK_TAG_NAMES = [
  'address',
  'article',
  'aside',
  'blockquote',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'ul',
];

export interface InlineRendererProps {
  children?: ReactNode;
}

export const InlineRenderer = ({ children }: InlineRendererProps) => {
  const { tokens } = useTheme();

  return <InheritedText color={tokens.colors.fg}>{children}</InheritedText>;
};

export const isInkBlockNode = (node: ElementContent): boolean => {
  return (
    (node.type === 'element' && BLOCK_TAG_NAMES.includes(node.tagName)) || isBlockMathNode(node)
  );
};

export const renderInkChildren = (
  nodes: ElementContent[],
  render: (node: ElementContent) => ReactNode,
): ReactNode[] => {
  const children: ReactNode[] = [];

  let inline: ReactNode[] = [];

  const flush = () => {
    if (inline.length > 0) {
      children.push(<InlineRenderer key={`inline:${children.length}`}>{inline}</InlineRenderer>);

      inline = [];
    }
  };

  nodes.forEach((node, index) => {
    if (isInkBlockNode(node)) {
      flush();

      children.push(<Fragment key={index}>{render(node)}</Fragment>);

      return;
    }

    if (inline.length === 0 && node.type === 'text' && node.value.trim() === '') {
      return;
    }

    inline.push(<Fragment key={index}>{render(node)}</Fragment>);
  });

  flush();

  return children;
};
