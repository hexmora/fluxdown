import { Subscription, UnsubscriptionError } from 'rxjs';
import { shallowEqual } from 'shallow-equal';

import type { StateSubscription } from '../../../__internal__';
import type { Distinctor, IReactiveState, StateSource, StateValue } from '../../../reactive-state';
import type { IReadableClosure, ListEntry, StateClosureSource } from '../../type';
import type {
  MarkedStateClosureDescriptor,
  StateClosureResult,
  StateClosureResultNode,
  StateClosureResultValue,
} from '../render';

import {
  assert,
  clearWithDescriptorScope,
  getReadableClosureScope,
  isNativeStateLike,
  isReactiveStateLike,
  observeState,
  ownReadableClosure,
  releaseReadableClosure,
  StateNode,
} from '../../../__internal__';
import { MutableState } from '../../../mutable-state';
import { ReactiveState, toState } from '../../../reactive-state';
import { batch } from '../../../state-graph';
import { toClosure } from '../../main';
import { isFreshDescriptor, isImmediateDescriptor, StateClosureHookRuntime } from '../../utils';
import {
  CollectionSubscriptions,
  type SubscriptionSlot,
} from '../../utils/collection-subscriptions';
import { createDeferredClosure } from '../../utils/deferred-closure';
import { isReadableClosure } from '../predicates';
import { render } from '../render';

type CollectionEntry<T, R> = Omit<ListEntry<T, R>, 'subscription'> & {
  value: R;
  inputClosure?: IReadableClosure<T>;
  native: boolean;
  completed: boolean;
  subscription?: StateSubscription;
};

/**
 * Follows the latest mapped child and releases the previous child graph on replacement.
 * Consecutive returns of the same raw state reuse its child closure and subscription.
 * Completed flows retain the final child graph until the closure is destroyed.
 */
export function switchMapClosure<S, R>(
  source: S,
  mapper: (value: StateValue<S>) => R & StateClosureResultNode,
  distinctor?: Distinctor<StateClosureResultValue<R>>,
): IReadableClosure<StateClosureResultValue<R>>;
export function switchMapClosure<S, R>(
  source: S,
  mapper: (value: StateValue<S>) => StateClosureResult<R>,
  distinctor?: Distinctor<R>,
): IReadableClosure<R>;
export function switchMapClosure<S, R>(
  source: S,
  mapper: (value: StateValue<S>) => StateClosureResult<R>,
  distinctor?: Distinctor<R>,
): IReadableClosure<R> {
  const closure = createDeferredClosure(() => {
    const input = toState(source);

    let cached: [IReactiveState<R>, IReadableClosure<R>] | null = null;

    clearWithDescriptorScope(scope, () => {
      cached = null;
    });

    const handleCreate = (value: StateValue<S>) => {
      const result = StateClosureHookRuntime.run(null, () => mapper(value));

      if (scope.destroyed) {
        return null;
      }

      return ownReadableClosure(
        scope,
        createDeferredClosure(() => {
          if (!isImmediateDescriptor(result) && isReactiveStateLike<R>(result)) {
            if (cached && cached[0] === result) {
              return cached[1];
            }

            const child = render<R>(result);

            cached = [result, child];

            return child;
          }

          cached = null;

          return render<R>(result);
        }),
      );
    };

    let previous = input.value;

    const initial = handleCreate(previous);

    assert(initial, 'Cannot set up a destroyed state closure.');

    let current = initial;

    let inner = current.value;

    const state: ReactiveState<R> = new ReactiveState({
      initial: inner.value,

      distinctor,

      emitter: (observer) => {
        let sourceSubscription: StateSubscription | undefined;

        let subscription: StateSubscription | null = null;

        let stopped = false;

        let completed = false;

        const handleError = (error: unknown) => {
          if (!stopped) {
            stopped = true;

            observer.error(error);
          }
        };

        const handleSchedule = () => {
          StateNode.get(state).schedule(handleUpdate);
        };

        const handleSubscribe = () => {
          const connection = observeState(inner, {
            next: handleSchedule,

            error: handleError,

            complete: handleSchedule,
          });

          if (stopped || state.closed) {
            connection.unsubscribe();
          } else {
            subscription = connection;
          }
        };

        const handleUpdate = () => {
          if (stopped || state.closed) {
            return;
          }

          try {
            const value = input.value;

            if (!Object.is(value, previous)) {
              const next = handleCreate(value);

              if (!next) {
                return;
              }

              try {
                const nextState = next.value;

                if (stopped || state.closed) {
                  releaseReadableClosure(scope, next);

                  return;
                }

                const oldSubscription = subscription;

                subscription = null;

                oldSubscription?.unsubscribe();

                releaseReadableClosure(scope, current);

                if (stopped || state.closed) {
                  releaseReadableClosure(scope, next);

                  return;
                }

                previous = value;

                current = next;

                inner = nextState;
              } catch (error) {
                try {
                  releaseReadableClosure(scope, next);
                } catch {
                  // Keep the failed replacement as the primary error.
                }

                throw error;
              }

              handleSubscribe();

              if (stopped || state.closed) {
                return;
              }
            }

            observer.next(inner.value);

            if (input.closed && inner.closed) {
              stopped = true;

              completed = true;

              observer.complete();
            }
          } catch (error) {
            handleError(error);
          }
        };

        const cleanup = () => {
          stopped = true;

          cached = null;

          const finalizers = new Subscription();

          finalizers.add(sourceSubscription);

          sourceSubscription = undefined;

          finalizers.add(subscription ?? undefined);

          subscription = null;

          if (!completed) {
            finalizers.add(() => releaseReadableClosure(scope, current));
          }

          try {
            finalizers.unsubscribe();
          } catch (error) {
            if (error instanceof UnsubscriptionError) {
              throw error.errors[0];
            }

            throw error;
          }
        };

        try {
          batch(() => {
            handleSubscribe();

            if (stopped || state.closed) {
              return;
            }

            const connection = observeState(input, {
              next: handleSchedule,

              error: handleError,

              complete: handleSchedule,
            });

            if (stopped || state.closed) {
              connection.unsubscribe();
            } else if (!connection.closed) {
              sourceSubscription = connection;
            }
          });
        } catch (error) {
          try {
            cleanup();
          } catch {
            // Keep the original connection failure.
          }

          throw error;
        }

        return cleanup;
      },
    });

    return state;
  }, true);

  const scope = getReadableClosureScope(closure);

  if (isReadableClosure(source)) {
    ownReadableClosure(scope, source);
  }

  return closure;
}

/**
 * Keeps one owned state flow per list position and follows its current value.
 * Branded descriptors infer their resolved value before inspecting tuple factories.
 */
export function mapEachClosure<T, R>(
  source: StateSource<readonly T[]>,
  mapper: (item: IReadableClosure<T>, index: number) => MarkedStateClosureDescriptor<R>,
  itemDistinctor?: Distinctor<T>,
): IReadableClosure<R[]>;
export function mapEachClosure<T, R>(
  source: StateSource<readonly T[]>,
  mapper: (item: IReadableClosure<T>, index: number) => StateClosureSource<R>,
  itemDistinctor?: Distinctor<T>,
): IReadableClosure<R[]>;
export function mapEachClosure<T, R>(
  source: StateSource<readonly T[]>,
  mapper: (item: IReadableClosure<T>, index: number) => StateClosureSource<R>,
  itemDistinctor?: Distinctor<T>,
): IReadableClosure<R[]> {
  const closure = createDeferredClosure(() => {
    const sourceState = input.value;

    const createEntry = (value: T, index: number): CollectionEntry<T, R> => {
      const item = new MutableState({ initial: value, distinctor: itemDistinctor });

      StateNode.get(item).dependOn(StateNode.get(sourceState), { ordering: true });

      const readable = createDeferredClosure(() => item);

      clearWithDescriptorScope(getReadableClosureScope(readable), () => item.destroy());

      ownReadableClosure(scope, readable);

      let child: IReadableClosure<R> | undefined;

      try {
        const result = StateClosureHookRuntime.run(null, () => mapper(readable, index));

        const direct = isFreshDescriptor<R>(result);

        child = direct ? render<R>(result) : createDeferredClosure(() => toClosure(result));

        if (!direct) {
          ownReadableClosure(getReadableClosureScope(child), readable);

          releaseReadableClosure(scope, readable);
        }

        ownReadableClosure(scope, child);

        const state = child.value;

        return {
          input: item,
          inputClosure: direct ? readable : undefined,
          closure: child,
          state,
          value: state.value,
          native: isNativeStateLike(state),
          completed: state.closed,
        };
      } catch (error) {
        try {
          if (child) {
            releaseReadableClosure(scope, child);
          }
        } finally {
          releaseReadableClosure(scope, readable);
        }

        throw error;
      }
    };

    let previousItems = sourceState.value;
    const entries = previousItems.map(createEntry);

    const state: ReactiveState<R[]> = new ReactiveState({
      initial: entries.map((entry) => entry.value),
      distinctor: shallowEqual,
      emitter: (observer) => {
        const subscriptions = new CollectionSubscriptions();

        const sourceSlot: SubscriptionSlot = {};

        let stopped = false;
        let completed = false;
        const isStopped = () => stopped || state.closed;

        let valuesChanged = false;

        const releaseEntries = (items: CollectionEntry<T, R>[]) => {
          const cleanup = new Subscription();

          for (const entry of items) {
            const { closure: child, inputClosure } = entry;

            cleanup.add(subscriptions.take(entry));

            cleanup.add(() => releaseReadableClosure(scope, child));

            if (inputClosure) {
              cleanup.add(() => releaseReadableClosure(scope, inputClosure));
            }
          }

          cleanup.unsubscribe();
        };

        const fail = (error: unknown) => {
          if (stopped) {
            return;
          }

          stopped = true;

          observer.error(error);
        };

        const refresh = () => {
          if (isStopped()) {
            return;
          }

          try {
            if (valuesChanged) {
              valuesChanged = false;

              observer.next(
                entries.map((entry) => (entry.native ? entry.value : entry.state.value)),
              );
            }

            if (
              completed &&
              entries.every((entry) => (entry.native ? entry.completed : entry.state.closed))
            ) {
              stopped = true;

              observer.complete();
            }
          } catch (error) {
            fail(error);
          }
        };

        const scheduleRefresh = () => {
          StateNode.get(state).schedule(refresh);
        };

        const connectEntry = (entry: CollectionEntry<T, R>) => {
          if (isStopped()) {
            return;
          }

          let connecting = true;

          const subscription = observeState(entry.state, {
            next: (value) => {
              const current = connecting ? entry.state.value : value;

              if (!entry.native || !Object.is(entry.value, current)) {
                entry.value = current;

                valuesChanged = true;

                scheduleRefresh();
              }
            },
            error: fail,
            complete: () => {
              entry.completed = true;

              if (completed) {
                scheduleRefresh();
              }
            },
          });

          connecting = false;

          subscriptions.add(entry, subscription, isStopped());
        };

        const update = (items: readonly T[]) => {
          if (stopped || items === previousItems) {
            return;
          }

          const created: CollectionEntry<T, R>[] = [];
          let removed: CollectionEntry<T, R>[] = [];

          try {
            for (let index = entries.length; index < items.length; index++) {
              created.push(createEntry(items[index], index));
            }

            const retainedLength = Math.min(entries.length, items.length);
            const previous = previousItems;
            removed = items.length < entries.length ? entries.splice(items.length) : [];

            for (const entry of created) {
              entries.push(entry);
            }

            previousItems = items;

            if (removed.length > 0 || created.length > 0) {
              valuesChanged = true;
            }

            batch(() => {
              for (let index = 0; index < retainedLength; index++) {
                if (itemDistinctor || !Object.is(previous[index], items[index])) {
                  entries[index].input.next(items[index]);
                }
              }

              if (itemDistinctor) {
                for (let index = retainedLength; index < entries.length; index++) {
                  entries[index].input.next(items[index]);
                }
              }

              created.forEach(connectEntry);

              const retired = removed;

              removed = [];

              releaseEntries(retired);

              if (valuesChanged) {
                scheduleRefresh();
              }
            });
          } catch (error) {
            try {
              releaseEntries([...removed, ...created]);
            } catch {
              // Keep the update failure primary after attempting every release.
            }

            fail(error);
          }
        };

        const cleanup = () => {
          stopped = true;

          subscriptions.unsubscribe();
        };

        try {
          batch(() => {
            entries.forEach(connectEntry);

            if (isStopped()) {
              return;
            }

            const subscription = observeState(sourceState, {
              next: update,
              error: fail,
              complete: () => {
                completed = true;

                batch(() => {
                  entries.forEach((entry) => entry.input.complete());
                  scheduleRefresh();
                });
              },
            });

            subscriptions.add(sourceSlot, subscription, isStopped());
          });
        } catch (error) {
          try {
            try {
              cleanup();
            } finally {
              releaseEntries(entries.splice(0));
            }
          } catch {
            // Keep the original connection failure.
          }

          throw error;
        }

        return cleanup;
      },
    });

    return state;
  }, true);

  const scope = getReadableClosureScope(closure);
  const input = ownReadableClosure(scope, toClosure(source));

  return closure;
}
