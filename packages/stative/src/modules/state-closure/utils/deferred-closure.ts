import type { IDestructible } from '../../destructible';
import type { IReactiveState } from '../../reactive-state';
import type { StateClosureResult } from '../exports';
import type { IReadableClosure } from '../type';

import { clearWithDescriptorScope, getReadableClosureScope } from '../../__internal__';
import { FactoryReadableClosure } from '../main';

/** Release internal setup captures while the closure's published state stays readable. */
export function createDeferredClosure<T>(
  factory: () => IReactiveState<T> & IDestructible,
  owned: true,
): IReadableClosure<T>;
export function createDeferredClosure<T>(
  factory: () => StateClosureResult<T>,
  owned?: false,
): IReadableClosure<T>;
export function createDeferredClosure<T>(
  factory: (() => StateClosureResult<T>) | null,
  owned = false,
): IReadableClosure<T> {
  const setup = () => {
    const render = factory!;

    factory = null;

    return render();
  };
  const closure = new FactoryReadableClosure<T>({ factory: setup, owned });

  clearWithDescriptorScope(getReadableClosureScope(closure), () => {
    factory = null;
  });

  return closure;
}
