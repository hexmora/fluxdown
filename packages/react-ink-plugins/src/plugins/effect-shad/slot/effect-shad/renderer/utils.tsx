import type { ReactElement, ReactNode } from 'react';

import { isArray, isNumber, isString } from '@fluxdown/utils';
import { Text } from 'ink';
import { cloneElement, isValidElement } from 'react';

import { mixHexColor } from '../../../../../base';

export interface ShadeContext {
  total: number;

  cursor: number;

  fg: string;

  bg: string;
}

const getElementChildren = (element: ReactElement): ReactNode => {
  const props = element.props as { children?: ReactNode } | null;

  return props?.children;
};

export const countNodeChars = (node: ReactNode): number => {
  if (isString(node)) {
    return Array.from(node).length;
  }

  if (isNumber(node)) {
    return String(node).length;
  }

  if (isArray(node)) {
    return node.reduce<number>((sum, item) => sum + countNodeChars(item), 0);
  }

  if (isValidElement(node)) {
    return countNodeChars(getElementChildren(node));
  }

  return 0;
};

export const renderShadedNode = (node: ReactNode, context: ShadeContext): ReactNode => {
  if (isString(node) || isNumber(node)) {
    const chars = Array.from(String(node));

    return chars.map((char) => {
      const position = context.cursor;

      context.cursor += 1;

      const ratio = context.total <= 1 ? 0.5 : position / (context.total - 1);

      const strength = 1 - ratio * 0.78;

      const color = mixHexColor(context.bg, context.fg, strength);

      return (
        <Text color={color} dimColor={ratio > 0.55} key={position}>
          {char}
        </Text>
      );
    });
  }

  if (isArray(node)) {
    return node.map((item) => renderShadedNode(item, context));
  }

  if (isValidElement(node)) {
    const children = getElementChildren(node);

    if (children === undefined) {
      return node;
    }

    return cloneElement(node, undefined, renderShadedNode(children, context));
  }

  return node;
};
