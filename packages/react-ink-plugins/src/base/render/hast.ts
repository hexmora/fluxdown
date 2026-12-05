import type { GetPropsFunction } from '@fluxdown/react-base-plugins/typings';
import type { Element, Parent, RootContent } from 'hast';

import { isString, last } from '@fluxdown/utils';

export const isBlockMathNode = (node: RootContent): boolean => {
  return (
    node.type === 'element' && node.tagName === 'span' && node.properties?.dataType === 'block-math'
  );
};

export const getInkProps: GetPropsFunction = (node) => {
  const properties = node?.properties ?? {};

  return {
    id: isString(properties.id) ? properties.id : undefined,
    checked: properties.checked === true,
  };
};

export const isLastChild = (current: Element | object, parents: Parent[]): boolean => {
  const parent = last(parents);

  const children = parent?.children.filter((child) => child.type !== 'text' || child.value.trim());

  return last(children) === current;
};

export const isImageOnlyParagraph = (node: Parent): boolean => {
  return (
    node.type === 'element' &&
    'tagName' in node &&
    node.tagName === 'p' &&
    node.children.length > 0 &&
    node.children.every(
      (child) =>
        (child.type === 'element' && child.tagName === 'img') ||
        (child.type === 'text' && child.value.trim() === ''),
    )
  );
};

export const isBlockMathOnlyParagraph = (node: Parent): boolean => {
  return (
    node.type === 'element' &&
    'tagName' in node &&
    node.tagName === 'p' &&
    node.children.length > 0 &&
    node.children.every(
      (child) => isBlockMathNode(child) || (child.type === 'text' && child.value.trim() === ''),
    )
  );
};
