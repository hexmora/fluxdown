import { UnsubscriptionError } from 'rxjs';

import type { DestroyableLike } from '../state';

import { has, isFunction } from '../utils';

type Cleanup = () => void;

type Cleanups = Cleanup | Cleanup[] | null;

export type DescriptorScope = {
  detached: boolean;
  destroyed: boolean;
  finalized: boolean;
  closures: Set<DestroyableLike> | null;
  detachers: Cleanups;
  resources: Cleanups;
};

export type ClosureContext = {
  scope: DescriptorScope | null;
  owners: number;
  activeOwners: number;
  originalDestroy: (() => void) | null;
};

type DescriptorClosureLike = DestroyableLike & {
  __closureContext?: ClosureContext | null;
};

const createClosureContext = (): ClosureContext => ({
  scope: null,
  owners: 0,
  activeOwners: 0,
  originalDestroy: null,
});

// oxlint-disable-next-line typescript/no-extraneous-class
export class DescriptorContext {
  private static constructionScope: DescriptorScope | null = null;

  static get(closure: DescriptorClosureLike): ClosureContext {
    if (has(closure, '__closureContext')) {
      if (closure.__closureContext) {
        return closure.__closureContext;
      }

      const context = createClosureContext();

      closure.__closureContext = context;

      return context;
    }

    const context = createClosureContext();

    Object.defineProperty(closure, '__closureContext', { value: context });

    return context;
  }

  static run<T>(scope: DescriptorScope, callback: () => T): T {
    const previous = this.constructionScope;

    this.constructionScope = scope;

    try {
      return callback();
    } finally {
      this.constructionScope = previous;
    }
  }

  static consume(): DescriptorScope | null {
    const scope = this.constructionScope;

    this.constructionScope = null;

    return scope;
  }
}

export const createDescriptorScope = (): DescriptorScope => ({
  detached: false,
  destroyed: false,
  finalized: false,
  closures: null,
  detachers: null,
  resources: null,
});

export const assertDescriptorScope = (scope: DescriptorScope) => {
  if (scope.detached || scope.destroyed) {
    throw new TypeError('Cannot build from a destroyed descriptor graph.');
  }
};

export const clearWithDescriptorScope = (scope: DescriptorScope, cleanup: () => void) => {
  if (scope.finalized) {
    cleanup();

    return;
  }

  scope.resources = appendCleanup(scope.resources, cleanup);
};

export const detachWithDescriptorScope = (scope: DescriptorScope, detach: () => void) => {
  if (scope.detached) {
    detach();

    return;
  }

  scope.detachers = appendCleanup(scope.detachers, detach);
};

const appendCleanup = (current: Cleanups, next: Cleanups): Cleanups => {
  if (!current || !next) {
    return current ?? next;
  }

  const result = isFunction(current) ? [current] : current;

  if (isFunction(next)) {
    result.push(next);
  } else {
    result.push(...next);
  }

  return result;
};

export const ownReadableClosure = <T extends DestroyableLike>(
  scope: DescriptorScope,
  closure: T,
): T => {
  if (scope.destroyed) {
    if (DescriptorContext.get(closure).owners === 0) {
      closure.destroy();
    }

    return closure;
  }

  if (scope.closures?.has(closure)) {
    return closure;
  }

  const context = DescriptorContext.get(closure);

  context.owners += 1;

  if (!scope.detached) {
    context.activeOwners += 1;
  }

  (scope.closures ??= new Set()).add(closure);

  return closure;
};

export const releaseReadableClosure = (scope: DescriptorScope, closure: DestroyableLike) => {
  if (!scope.closures?.delete(closure)) {
    return;
  }

  const context = DescriptorContext.get(closure);

  context.owners -= 1;

  if (!scope.detached) {
    context.activeOwners -= 1;
  }

  if (context.owners === 0) {
    closure.destroy();
  }
};

const appendCleanupError = (errors: unknown[] | undefined, error: unknown): unknown[] => {
  const result = errors ?? [];

  if (error instanceof UnsubscriptionError) {
    result.push(...error.errors);
  } else {
    result.push(error);
  }

  return result;
};

const runCleanups = (cleanups: Cleanups, reverse = false) => {
  if (!cleanups) {
    return;
  }

  if (isFunction(cleanups)) {
    cleanups();

    return;
  }

  let errors: unknown[] | undefined;

  for (
    let index = reverse ? cleanups.length - 1 : 0;
    reverse ? index >= 0 : index < cleanups.length;
    index += reverse ? -1 : 1
  ) {
    try {
      const cleanup = cleanups[index];

      cleanup();
    } catch (error) {
      errors = appendCleanupError(errors, error);
    }
  }

  if (errors) {
    throw new UnsubscriptionError(errors);
  }
};

const detachDescriptorScope = (scope: DescriptorScope) => {
  if (scope.detached) {
    return;
  }

  scope.detached = true;

  let errors: unknown[] | undefined;

  // Publish every released owner before cleanup can reenter another shared scope.
  if (scope.closures) {
    for (const closure of scope.closures) {
      try {
        DescriptorContext.get(closure).activeOwners -= 1;
      } catch (error) {
        errors = appendCleanupError(errors, error);
      }
    }
  }

  const detachers = scope.detachers;

  scope.detachers = null;

  try {
    runCleanups(detachers, true);
  } catch (error) {
    errors = appendCleanupError(errors, error);
  }

  if (scope.closures) {
    for (const closure of scope.closures) {
      try {
        const { scope: childScope, activeOwners } = DescriptorContext.get(closure);

        if (childScope && activeOwners === 0) {
          detachDescriptorScope(childScope);
        }
      } catch (error) {
        errors = appendCleanupError(errors, error);
      }
    }
  }

  if (errors) {
    throw new UnsubscriptionError(errors);
  }
};

export const destroyDescriptorScope = (scope: DescriptorScope, destroy?: () => void) => {
  if (scope.destroyed) {
    return;
  }

  scope.destroyed = true;

  let errors: unknown[] | undefined;

  try {
    detachDescriptorScope(scope);
  } catch (error) {
    errors = appendCleanupError(errors, error);
  }

  if (scope.closures) {
    const closures = [...scope.closures];

    for (let index = closures.length - 1; index >= 0; index--) {
      try {
        releaseReadableClosure(scope, closures[index]);
      } catch (error) {
        errors = appendCleanupError(errors, error);
      }
    }

    scope.closures = null;
  }

  try {
    destroy?.();
  } catch (error) {
    errors = appendCleanupError(errors, error);
  }

  while (scope.resources) {
    const resources = scope.resources;

    scope.resources = null;

    try {
      runCleanups(resources);
    } catch (error) {
      errors = appendCleanupError(errors, error);
    }
  }

  scope.finalized = true;

  if (errors) {
    throw new UnsubscriptionError(errors);
  }
};

export const bindRootDescriptorScope = <T extends DestroyableLike>(
  scope: DescriptorScope,
  closure: T,
): T => {
  const context = DescriptorContext.get(closure);

  const previous = context.scope;

  if (previous === scope) {
    return closure;
  }

  if (previous) {
    if (previous.resources) {
      scope.resources = appendCleanup(scope.resources, previous.resources);

      previous.resources = null;
    }

    if (previous.detachers) {
      scope.detachers = appendCleanup(scope.detachers, previous.detachers);

      previous.detachers = null;
    }

    if (previous.closures) {
      for (const child of previous.closures) {
        ownReadableClosure(scope, child);

        releaseReadableClosure(previous, child);
      }
    }
  } else {
    context.originalDestroy = closure.destroy.bind(closure);

    closure.destroy = () => {
      const originalDestroy = context.originalDestroy;

      try {
        destroyDescriptorScope(context.scope!, originalDestroy ?? undefined);
      } finally {
        context.originalDestroy = null;
      }
    };
  }

  context.scope = scope;

  return closure;
};

export const getReadableClosureScope = (closure: DestroyableLike): DescriptorScope => {
  const { scope: current } = DescriptorContext.get(closure);

  if (current) {
    return current;
  }

  const scope = createDescriptorScope();

  bindRootDescriptorScope(scope, closure);

  return scope;
};
