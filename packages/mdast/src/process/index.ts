import type { Parent, RootContent } from 'mdast';

import { assert } from '@fluxdown/utils';

import type { ProcessMdastParams, ProcessMdastRunnerParams } from './type';
import type { ProcessFrame } from './utils';

import { getIndex, getParents, insertChildren, pushChildren } from './utils';

export * from './type';

/** Visits a mutable tree with child snapshots and live sibling positions. */
export const processMdast = <T extends RootContent | Parent>({
  node: root,
  runner,
  allows,
  order = 'pre',
  rightFirst = false,
  scope = 'tree',
}: ProcessMdastParams<T>) => {
  let stopped = false;
  let skipped = false;
  let visiting = false;

  const stack: ProcessFrame<T>[] = [{ node: root }];
  const active = new Set<Parent | RootContent>();
  const types = Array.isArray(allows) && allows.length > 4 ? new Set(allows) : undefined;
  const isAllowed = (type: string) => {
    if (typeof allows === 'string') {
      return type === allows;
    }

    return types ? types.has(type) : !allows || allows.includes(type);
  };

  const assertOpen = (name: 'break' | 'skipTree') => {
    if (!visiting) {
      throw Error(`processMdast: ${name} must be called during a visit`);
    }
  };

  const breakWalk = () => {
    assertOpen('break');
    stopped = true;
  };

  const skipTree = () => {
    assertOpen('skipTree');
    skipped = true;
  };

  const visit = (frame: ProcessFrame<T>, parent: Parent | undefined, index: number | undefined) => {
    const { node } = frame;

    const deep = frame.parent?.parent?.parent?.parent !== undefined;
    const params: ProcessMdastRunnerParams<T> = {
      node,
      parent,
      parents: deep ? [] : getParents(frame.parent),
      index,
      break: breakWalk,
      skipTree,
      insertNext(content, replaceCurrent = false) {
        if (!parent) {
          return;
        }

        const offset = getIndex(parent, node, index);

        assert(offset !== -1, 'processMdast: cannot insert next to a detached node');

        insertChildren(
          parent.children,
          replaceCurrent ? offset : offset + 1,
          replaceCurrent ? 1 : 0,
          content,
        );
      },
    };

    if (deep) {
      let parents: Parent[] | undefined;

      Object.defineProperty(params, 'parents', {
        enumerable: true,
        configurable: true,
        get: () => (parents ??= getParents(frame.parent)),
        set: (value: Parent[]) => {
          parents = value;
        },
      });
    }

    visiting = true;

    try {
      runner(params);
    } finally {
      visiting = false;
    }
  };

  while (stack.length > 0) {
    if (stopped) {
      break;
    }

    const frame = stack.pop()!;
    const { node, phase } = frame;

    if (phase === 'exit') {
      active.delete(node);
      continue;
    }

    const parent = frame.parent?.node as Parent | undefined;
    const index = parent ? getIndex(parent, node, frame.hintIndex) : undefined;

    if (index === -1) {
      if (phase === 'post') {
        active.delete(node);
      }

      continue;
    }

    skipped = false;

    const allowed = isAllowed(node.type);

    if (phase === 'in') {
      if (allowed) {
        visit(frame, parent, index);
      }

      continue;
    }

    const children = (node as Parent).children;

    if (!Array.isArray(children) || children.length === 0) {
      if (allowed) {
        visit(frame, parent, index);
      }

      if (phase === 'post') {
        active.delete(node);
      }

      continue;
    }

    if (order === 'post' || (order === 'pre' && !allowed)) {
      // Without an immediate callback, the stack itself can hold the snapshot.
      const firstChild = stack.length + 1;
      stack.push(frame);
      pushChildren(frame, children, active, rightFirst, scope, stack);

      if (stack.length > firstChild) {
        active.add(node);

        if (order === 'post') {
          frame.phase = 'post';
          frame.seen ??= new WeakSet();

          for (let child = firstChild; child < stack.length; child += 1) {
            frame.seen.add(stack[child]!.node);
          }
        } else {
          frame.phase = 'exit';
        }
      } else {
        stack.pop();

        if (order === 'post') {
          if (allowed) {
            visit(frame, parent, index);
          }

          if (phase === 'post') {
            active.delete(node);
          }
        }
      }

      continue;
    }

    const pending: ProcessFrame<T>[] = [];
    pushChildren(frame, children, active, rightFirst, scope, pending);

    if (order === 'pre') {
      visit(frame, parent, index);

      if (skipped || stopped) {
        continue;
      }
    }

    if (pending.length === 0) {
      if (order !== 'pre' && allowed) {
        visit(frame, parent, index);
      }

      continue;
    }

    active.add(node);

    if (order === 'in') {
      const first = pending.pop()!;
      stack.push({ node, phase: 'exit' });

      for (const child of pending) {
        stack.push(child);
      }

      frame.phase = 'in';
      stack.push(frame, first);
      continue;
    }

    frame.phase = 'exit';
    stack.push(frame);

    for (const child of pending) {
      stack.push(child);
    }
  }
};
