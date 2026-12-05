import type { Parent, RootContent } from 'mdast';

const MAX_SPLICE_ITEMS = 16_384;

export const insertChildren = (
  children: RootContent[],
  index: number,
  remove: number,
  inserted: RootContent[],
) => {
  if (inserted.length <= MAX_SPLICE_ITEMS) {
    children.splice(index, remove, ...inserted);
    return;
  }

  const items = children === inserted ? inserted.slice() : inserted;
  const previousLength = children.length;
  children.length += items.length - remove;
  children.copyWithin(index + items.length, index + remove, previousLength);

  for (let offset = 0; offset < items.length; offset += 1) {
    children[index + offset] = items[offset]!;
  }
};

export type ProcessFrame<T> = {
  node: RootContent | T;
  parent?: ProcessFrame<T>;
  hintIndex?: number;
  phase?: 'post' | 'in' | 'exit';
  seen?: WeakSet<Parent | RootContent>;
  childParents?: Parent[];
};

export const getIndex = (
  parent: Parent,
  node: Parent | RootContent,
  hintIndex?: number,
): number => {
  const children: readonly (Parent | RootContent)[] = parent.children;

  return hintIndex !== undefined && children[hintIndex] === node
    ? hintIndex
    : children.indexOf(node);
};

export const getParents = <T extends Parent | RootContent>(parent: ProcessFrame<T> | undefined) => {
  if (!parent) {
    return [];
  }

  if (!parent.childParents) {
    const parents: Parent[] = [];

    for (let frame: ProcessFrame<T> | undefined = parent; frame; frame = frame.parent) {
      parents.push(frame.node as Parent);
    }

    parent.childParents = parents;
  }

  return parent.childParents;
};

export const pushChildren = <T extends Parent | RootContent>(
  frame: ProcessFrame<T>,
  children: readonly RootContent[],
  active: ReadonlySet<Parent | RootContent>,
  rightFirst: boolean,
  scope: 'tree' | 'tail',
  output: ProcessFrame<T>[],
): void => {
  const { node, seen } = frame;
  const firstIndex = scope === 'tail' ? children.length - 1 : 0;

  // Capture the children before a runner can mutate them. The stack is LIFO.
  for (
    let index = rightFirst ? firstIndex : children.length - 1;
    rightFirst ? index < children.length : index >= firstIndex;
    index += rightFirst ? 1 : -1
  ) {
    const child = children[index];

    if (child && child !== node && !active.has(child) && !seen?.has(child)) {
      output.push({ node: child, parent: frame, hintIndex: index });
    }
  }
};
