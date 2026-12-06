import type { ProcessMdastRunnerParams } from '@fluxdown/mdast';
import type { Parent, RootContent } from 'mdast';

import { has, isArray, isEmpty, isString, isUndefined } from '@fluxdown/utils';

import { isRepairNodeType } from './node';
import { isRepairTextSource } from './syntax';

interface RepairNodeSnapshot {
  node: Parent | RootContent;

  source: string | undefined;

  keys: string[];

  values: unknown[];
}

const isTrackedField = (key: string): boolean => key !== 'position' && key !== 'data';

const isArrayShallowEqual = (left: readonly unknown[], right: readonly unknown[]): boolean => {
  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }

  return true;
};

/**
 * Fresh text fragments may retain verified raw source that corresponds to their value exactly
 * or, like parsed multiline text in a container, apart from verified container prefixes.
 */
const hasRepairTextSource = (node: Parent | RootContent): boolean => {
  return (
    isRepairNodeType(node, 'text') &&
    isString(node.data?.source) &&
    isRepairTextSource(node.data.source, node.value)
  );
};

const snapshotRepairNode = (node: Parent | RootContent): RepairNodeSnapshot => {
  const record = node as unknown as Record<string, unknown>;

  const keys: string[] = [];

  const values: unknown[] = [];

  for (const key of Object.keys(record)) {
    if (!isTrackedField(key)) {
      continue;
    }

    const value = record[key];

    keys.push(key);

    values.push(isArray(value) ? [...value] : value);
  }

  return {
    node,
    source: node.data?.source,
    keys,
    values,
  };
};

const isRepairNodeChanged = ({ node, source, keys, values }: RepairNodeSnapshot): boolean => {
  if (source !== node.data?.source) {
    return true;
  }

  const record = node as unknown as Record<string, unknown>;

  let trackedCount = 0;

  for (const key of Object.keys(record)) {
    if (isTrackedField(key)) {
      trackedCount += 1;
    }
  }

  if (trackedCount !== keys.length) {
    return true;
  }

  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]!;

    if (!has(record, key)) {
      return true;
    }

    const previous = values[index];
    const current = record[key];

    if (isArray(previous)) {
      if (!isArray(current) || !isArrayShallowEqual(previous, current)) {
        return true;
      }
    } else if (previous !== current) {
      return true;
    }
  }

  return false;
};

const getRepairAncestors = (
  root: Parent | RootContent,
  target: Parent,
): (Parent | RootContent)[] => {
  const pending = [{ node: root, parents: [] as (Parent | RootContent)[] }];

  while (pending.length > 0) {
    const entry = pending.pop();

    if (!entry) {
      break;
    }

    if (entry.node === target) {
      return entry.parents;
    }

    if ('children' in entry.node) {
      const nextParents = [...entry.parents, entry.node];

      for (const child of entry.node.children) {
        pending.push({ node: child, parents: nextParents });
      }
    }
  }

  return [];
};

/**
 * Track the local mutation boundary and discard provenance that no longer describes it.
 */
export class RepairSourceTracker<T extends Parent | RootContent> {
  private readonly params: ProcessMdastRunnerParams<T>;

  private readonly children: RootContent[] | null;

  private readonly parentChildren: RootContent[] | undefined;

  private readonly parentLength: number | undefined;

  private readonly snapshots: RepairNodeSnapshot[];

  private recursiveChanges: (Parent | RootContent)[] | null = null;

  private insertions: RootContent[] | null = null;

  constructor(params: ProcessMdastRunnerParams<T>) {
    this.params = params;

    const { node, parent, index } = params;

    this.children = 'children' in node && node.children.length > 0 ? [...node.children] : null;

    this.parentChildren = parent?.children;

    this.parentLength = this.parentChildren?.length;

    const snapshots: RepairNodeSnapshot[] = [snapshotRepairNode(node)];

    if (this.children) {
      for (const child of this.children) {
        snapshots.push(snapshotRepairNode(child));
      }
    }

    if (!isUndefined(index) && this.parentChildren) {
      const previousSibling = this.parentChildren[index - 1];
      const nextSibling = this.parentChildren[index + 1];

      if (previousSibling) {
        snapshots.push(snapshotRepairNode(previousSibling));
      }

      if (nextSibling) {
        snapshots.push(snapshotRepairNode(nextSibling));
      }
    }

    this.snapshots = snapshots;
  }

  private hasTrackedNode(target: Parent | RootContent): boolean {
    return this.snapshots.some(({ node }) => node === target);
  }

  recordInsertions(content: RootContent[]): void {
    for (const item of content) {
      if (!this.hasTrackedNode(item)) {
        (this.insertions ??= []).push(item);
      }
    }
  }

  runRecursive(node: Parent, run: () => void): void {
    const source = node.data?.source;

    const ancestors = getRepairAncestors(this.params.node, node);

    try {
      run();
    } finally {
      if (source !== node.data?.source && ancestors.length > 0) {
        (this.recursiveChanges ??= []).push(...ancestors);
      }
    }
  }

  invalidate(): void {
    const { node, parent, parents, index } = this.params;

    let changed: (Parent | RootContent)[] | null = null;

    for (const snapshot of this.snapshots) {
      if (isRepairNodeChanged(snapshot)) {
        (changed ??= []).push(snapshot.node);
      }
    }

    const parentChanged = Boolean(
      parent &&
      (parent.children !== this.parentChildren ||
        parent.children.length !== this.parentLength ||
        (!isUndefined(index) && parent.children[index] !== node)),
    );

    if (!changed && !parentChanged && !this.recursiveChanges) {
      return;
    }

    const invalid: (Parent | RootContent)[] = [
      ...(changed ?? []),
      ...parents,
      ...(this.recursiveChanges ?? []),
    ];

    if (this.insertions) {
      for (const item of this.insertions) {
        if (!hasRepairTextSource(item)) {
          invalid.push(item);
        }
      }
    }

    if (parent && parentChanged && !isUndefined(index)) {
      const replacement = parent.children[index];

      if (replacement && !this.hasTrackedNode(replacement) && !hasRepairTextSource(replacement)) {
        invalid.push(replacement);
      }
    }

    if (
      changed &&
      this.children &&
      changed.some((changedNode) => this.children!.includes(changedNode as RootContent))
    ) {
      invalid.push(node);
    }

    if ('children' in node) {
      for (const child of node.children) {
        if (!this.children?.includes(child) && !hasRepairTextSource(child)) {
          invalid.push(child);
        }
      }
    }

    for (const changedNode of invalid) {
      if (isUndefined(changedNode.data?.source)) {
        continue;
      }

      delete changedNode.data.source;

      if (isEmpty(changedNode.data)) {
        delete changedNode.data;
      }
    }
  }
}
