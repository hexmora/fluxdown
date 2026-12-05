import { shallowEqual } from 'shallow-equal';

import type { Distinctor } from '../../../reactive-state';
import type { AnyMappingFunction, StateClosureResult } from '../../exports';
import type { IReadableClosure } from '../../type';

import { clearWithDescriptorScope, getReadableClosureScope } from '../../../__internal__';
import { mapState, ReactiveState } from '../../../reactive-state';
import { createDeferredClosure } from '../deferred-closure';
import { StateClosureHookRuntime } from '../hook-runtime';
import { getMapperComparers } from '../memo';

const destroyHooks = (hooks: StateClosureHookRuntime) => () => hooks.destroy();

/** Builds functional closures lazily and keeps mapper hooks local to each instance. */
export const createMappedStateClosure = <T>(
  mapper: AnyMappingFunction,
  readInputs: () => unknown,
  dependencies: IReadableClosure<unknown>[],
  kind: 'mapper' | 'once',
  distinctor?: Distinctor<T>,
): IReadableClosure<T> => {
  const createOutput = () => {
    const comparers = getMapperComparers(mapper);

    let previous: { inputs: unknown; result: T } | null = null;

    const read = () => {
      const inputs = readInputs();

      if (previous && comparers?.inputs?.(previous.inputs, inputs)) {
        return previous.result;
      }

      const result = hooks.render(() => mapper(inputs)) as T;

      if (comparers?.inputs) {
        previous = { inputs, result };
      }

      return result;
    };

    const [first, ...rest] = dependencies;

    const state = first
      ? mapState(
          [first.value, ...rest.map((dependency) => dependency.value)],
          (values, prev) => (prev && shallowEqual(values, prev[0]) ? prev[1] : read()),
          distinctor ?? comparers?.returns,
        )
      : ReactiveState.of(read());

    return state;
  };

  const closure: IReadableClosure<T> =
    kind === 'once'
      ? createDeferredClosure<T>(
          () => hooks.render(() => mapper(readInputs())) as StateClosureResult<T>,
        )
      : createDeferredClosure<T>(createOutput, true);

  const hooks = new StateClosureHookRuntime(kind, closure);

  clearWithDescriptorScope(getReadableClosureScope(closure), destroyHooks(hooks));

  return closure;
};
