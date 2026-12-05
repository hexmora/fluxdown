import type { Parent, RootContent } from 'mdast';

const activePassNodes: Array<WeakSet<object>> = [];

/**
 * Begin a pass-scoped registry of newly created open phrasing wrappers.
 * Callers must invoke the returned disposer in a `finally` block.
 */
export const enterOpenRepairPhrasingPass = (): (() => void) => {
  const scope = new WeakSet<object>();

  activePassNodes.push(scope);

  return () => {
    const index = activePassNodes.lastIndexOf(scope);

    if (index !== -1) {
      activePassNodes.splice(index, 1);
    }
  };
};

/**
 * Mark a phrasing parent explicitly created by a repair plugin in the current pass
 * as still open at the stream tail.
 */
export const markOpenRepairPhrasing = <T extends Parent | RootContent>(node: T): T => {
  const scope = activePassNodes.at(-1);

  if (scope) {
    scope.add(node);
  }

  return node;
};

/**
 * Whether `node` was explicitly created as an open phrasing wrapper during the active pass.
 * Source-less nodes produced outside the active repair pass return `false`.
 */
export const isOpenRepairPhrasing = (node: Parent | RootContent): boolean => {
  const scope = activePassNodes.at(-1);

  return Boolean(scope?.has(node));
};
