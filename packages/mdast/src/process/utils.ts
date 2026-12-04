import type { Parent, RootContent } from 'mdast';

import { isUndefined } from '@fluxdown/utils';

import { isMdastParent } from '../detect';

export type ProcessFrame<T> = {
  parents: Parent[];

  node: RootContent | T;

  hintIndex?: number;
};

export const getIndex = (
  parent: Parent,
  node: Parent | RootContent,
  hintIndex?: number,
): number => {
  const children: readonly (Parent | RootContent)[] = parent.children;

  if (!isUndefined(hintIndex) && children[hintIndex] === node) {
    return hintIndex;
  }

  return children.indexOf(node);
};

export const getChildren = <T extends Parent | RootContent>(
  { node, parents }: ProcessFrame<T>,
  rightFirst: boolean,
  scope: 'tree' | 'tail',
): ProcessFrame<T>[] | null => {
  if (!isMdastParent(node)) {
    return null;
  }

  const { children } = node;

  if (children.length === 0) {
    return null;
  }

  const childParents = [node, ...parents];

  const frames: ProcessFrame<T>[] = [];

  const firstIndex = scope === 'tail' ? children.length - 1 : 0;

  // Capture the children before a runner can mutate them. The stack is LIFO.
  for (
    let index = rightFirst ? firstIndex : children.length - 1;
    rightFirst ? index < children.length : index >= firstIndex;
    index += rightFirst ? 1 : -1
  ) {
    const child = children[index];

    if (child) {
      frames.push({ node: child, parents: childParents, hintIndex: index });
    }
  }

  return frames.length > 0 ? frames : null;
};
