import { Subscription } from 'rxjs';
import { shallowEqual } from 'shallow-equal';

import type { StateSubscription } from '../../../__internal__';
import type { IReactiveState, StateSource } from '../../../reactive-state';
import type { IReadableClosure, StateClosureSource } from '../../type';
import type { MarkedStateClosureDescriptor } from '../render';

import {
  clearWithDescriptorScope,
  getReadableClosureScope,
  isNativeStateLike,
  observeState,
  ownReadableClosure,
  releaseReadableClosure,
  StateNode,
} from '../../../__internal__';
import { ReactiveState } from '../../../reactive-state';
import { batch } from '../../../state-graph';
import { toClosure } from '../../main';
import { isStateClosureDescriptor } from '../../utils';
import {
  CollectionSubscriptions,
  type SubscriptionSlot,
} from '../../utils/collection-subscriptions';
import { createDeferredClosure } from '../../utils/deferred-closure';
import { render } from '../render';

type KeyedEntry<T> = {
  closure: IReadableClosure<T>;
  state: IReactiveState<T>;
  value: T;
  native: boolean;
  completed: boolean;
  subscription?: StateSubscription;
};

/**
 * Keeps one owned child per input identity, using Map key equality.
 * Reordering retains children; duplicate items share a child and appear in every output slot.
 */
export function mapKeyedClosure<T, R>(
  source: StateSource<readonly T[]>,
  mapper: (item: T) => MarkedStateClosureDescriptor<R>,
): IReadableClosure<R[]>;
export function mapKeyedClosure<T, R>(
  source: StateSource<readonly T[]>,
  mapper: (item: T) => StateClosureSource<R>,
): IReadableClosure<R[]>;
export function mapKeyedClosure<T, R>(
  source: StateSource<readonly T[]>,
  mapper: (item: T) => StateClosureSource<R>,
): IReadableClosure<R[]> {
  const closure = createDeferredClosure(() => {
    const sourceState = input.value;

    const createEntry = (item: T): KeyedEntry<R> => {
      const child = createDeferredClosure(() => {
        const childScope = getReadableClosureScope(child);

        const result = mapper(item);

        const mapped = ownReadableClosure(
          childScope,
          isStateClosureDescriptor<R>(result) ? render<R>(result) : toClosure(result),
        );

        const disconnect = StateNode.get(mapped.value).dependOn(StateNode.get(sourceState), {
          ordering: true,
        });

        clearWithDescriptorScope(childScope, disconnect);

        return mapped;
      });

      ownReadableClosure(scope, child);

      try {
        const state = child.value;

        return {
          closure: child,
          state,
          value: state.value,
          native: isNativeStateLike(state),
          completed: state.closed,
        };
      } catch (error) {
        releaseReadableClosure(scope, child);

        throw error;
      }
    };

    let previousItems = sourceState.value;

    let entries = new Map<T, KeyedEntry<R>>();

    let slots = previousItems.map((item) => {
      let entry = entries.get(item);

      if (!entry) {
        entry = createEntry(item);

        entries.set(item, entry);
      }

      return entry;
    });

    const state: ReactiveState<R[]> = new ReactiveState({
      initial: slots.map((entry) => entry.value),
      distinctor: shallowEqual,
      emitter: (observer) => {
        const subscriptions = new CollectionSubscriptions();

        const sourceSlot: SubscriptionSlot = {};

        let stopped = false;

        let sourceCompleted = false;

        let completed = false;

        let valuesChanged = false;

        const isStopped = () => stopped || state.closed;

        const releaseEntries = (removed: Iterable<KeyedEntry<R>>) => {
          const cleanup = new Subscription();

          for (const entry of removed) {
            cleanup.add(subscriptions.take(entry));

            cleanup.add(() => releaseReadableClosure(scope, entry.closure));
          }

          cleanup.unsubscribe();
        };

        const fail = (error: unknown) => {
          if (!stopped) {
            stopped = true;

            observer.error(error);
          }
        };

        const refresh = () => {
          if (isStopped()) {
            return;
          }

          try {
            if (valuesChanged) {
              valuesChanged = false;

              observer.next(slots.map((entry) => (entry.native ? entry.value : entry.state.value)));
            }

            if (
              sourceCompleted &&
              slots.every((entry) => (entry.native ? entry.completed : entry.state.closed))
            ) {
              stopped = true;

              completed = true;

              observer.complete();
            }
          } catch (error) {
            fail(error);
          }
        };

        const scheduleRefresh = () => StateNode.get(state).schedule(refresh);

        const connectEntry = (entry: KeyedEntry<R>) => {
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

              if (sourceCompleted) {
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

          const created: KeyedEntry<R>[] = [];
          let removed: KeyedEntry<R>[] = [];

          try {
            let prefix = 0;

            while (
              prefix < previousItems.length &&
              prefix < items.length &&
              Object.is(previousItems[prefix], items[prefix])
            ) {
              prefix += 1;
            }

            if (prefix === previousItems.length && items.length >= prefix) {
              for (let index = prefix; index < items.length; index++) {
                const item = items[index];
                let entry = entries.get(item);

                if (!entry) {
                  entry = createEntry(item);

                  entries.set(item, entry);

                  created.push(entry);
                }

                slots.push(entry);
              }

              valuesChanged ||= items.length !== previousItems.length;

              previousItems = items;

              batch(() => {
                created.forEach(connectEntry);

                if (valuesChanged) {
                  scheduleRefresh();
                }
              });

              return;
            }

            const next = new Map<T, KeyedEntry<R>>();
            const nextSlots = items.map((item) => {
              let entry = next.get(item) ?? entries.get(item);

              if (!entry) {
                entry = createEntry(item);

                created.push(entry);
              }

              next.set(item, entry);

              return entry;
            });

            for (const [item, entry] of entries) {
              if (!next.has(item)) {
                removed.push(entry);
              }
            }

            entries = next;

            valuesChanged ||=
              slots.length !== nextSlots.length ||
              slots.some((entry, index) => entry !== nextSlots[index]);

            slots = nextSlots;

            previousItems = items;

            batch(() => {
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

          try {
            subscriptions.unsubscribe();
          } finally {
            if (!completed) {
              const previous = entries;

              entries = new Map();

              slots = [];

              releaseEntries(previous.values());
            }
          }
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
                sourceCompleted = true;

                scheduleRefresh();
              },
            });

            subscriptions.add(sourceSlot, subscription, isStopped());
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

  const input = ownReadableClosure(scope, toClosure(source));

  return closure;
}
