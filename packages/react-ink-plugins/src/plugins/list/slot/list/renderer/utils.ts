import type { Element, ElementContent } from 'hast';

export const getListItems = (node: ElementContent): Element[] => {
  if (node.type !== 'element') {
    return [];
  }

  return node.children.filter(
    (child): child is Element => child.type === 'element' && child.tagName === 'li',
  );
};

export const isTaskItem = (node: Element): boolean => {
  return node.children.some(
    (child) =>
      child.type === 'element' &&
      (child.tagName === 'input' || (child.tagName === 'p' && isTaskItem(child))),
  );
};
