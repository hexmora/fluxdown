import { Subscription, UnsubscriptionError } from 'rxjs';

import type { IReactiveState, IReadableClosure, StateSubscriber } from '..';

import {
  BaseStateClosure,
  FactoryReadableClosure,
  mapEachClosure,
  mapKeyedClosure,
  MutableState,
  ReactiveState,
  S,
  switchMapClosure,
} from '..';
import { countStateObservers } from '../../../../scripts/testing/state';
import { getReadableClosureScope } from '../modules/__internal__';

test.each(['positional', 'keyed'] as const)(
  'releases retired %s entries on replacement or comparison failure',
  (kind) => {
    const input = MutableState.of(kind === 'keyed' ? [1] : [0, 1]);
    const old = MutableState.of(11);
    const failure = new Error('list update failed');
    const destroy = jest.fn();

    class Child extends BaseStateClosure<number> {
      protected render() {
        this.clearable(destroy);

        return old;
      }
    }

    class Unconnectable extends MutableState<number> {
      override observe(): never {
        throw failure;
      }
    }

    const list =
      kind === 'keyed'
        ? mapKeyedClosure(input, (key) =>
            key === 1 ? new Child() : new Unconnectable({ initial: 2 }),
          )
        : mapEachClosure(
            input,
            (_, index) => (index === 1 ? new Child() : ReactiveState.of(0)),
            (before, after) => {
              if (after === 2) {
                throw failure;
              }
              return before === after;
            },
          );
    const error = jest.fn();
    const listener = list.value.subscribe({ error });

    expect(countStateObservers(old)).toBe(1);
    input.next([2]);

    expect(error.mock.calls).toEqual([[failure]]);
    expect(listener.closed).toBe(true);
    expect(countStateObservers(old)).toBe(0);
    expect(destroy).toHaveBeenCalledTimes(1);

    list.destroy();
    expect(destroy).toHaveBeenCalledTimes(1);
  },
);

test.each(['positional', 'keyed'] as const)(
  'disconnects a %s child returned after synchronous unmount without observing later children',
  (kind) => {
    const input = MutableState.of<number[]>([]);
    const closed = jest.fn();
    const later = jest.fn();
    class Child extends MutableState<number> {
      override observe(subscriber: StateSubscriber<number>) {
        const subscription = super.observe(subscriber);
        const unsubscribe = subscription.unsubscribe.bind(subscription);
        jest.spyOn(subscription, 'unsubscribe').mockImplementation(() => {
          if (!subscription.closed) {
            closed();
          }
          unsubscribe();
        });
        if (this.value === 0) {
          owner.destroy();
        } else {
          later();
        }
        return subscription;
      }
    }
    const create = (index: number) => new Child({ initial: index });
    const owner: IReadableClosure<number[]> =
      kind === 'keyed'
        ? mapKeyedClosure(input, create)
        : mapEachClosure(input, (_, index) => create(index));
    const output = owner.value.subscribe(() => {});

    input.next([0, 1]);

    expect(output.closed).toBe(true);
    expect(later).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(countStateObservers(input)).toBe(0);
  },
);

test('closes the inner switch subscription even if the input unsubscribe throws', () => {
  const error = new Error('external teardown');
  const source: IReactiveState<number> = {
    value: 0,
    closed: false,
    subscribe() {
      return new Subscription(() => {
        throw error;
      });
    },
  };
  const inner = MutableState.of(5);
  const owner = switchMapClosure(source, () => inner);
  const output = owner.value;
  const listener = output.subscribe(() => {});
  expect(countStateObservers(inner)).toBe(1);

  try {
    owner.destroy();
    throw new Error('Expected teardown failure');
  } catch (failure) {
    expect(failure).toBeInstanceOf(UnsubscriptionError);
    expect((failure as UnsubscriptionError).errors[0]).toBe(error);
  }

  expect(listener.closed).toBe(true);
  expect(countStateObservers(inner)).toBe(0);
  expect(output.value).toBe(5);
});

test('releases a failed switch candidate while retaining the closed output handle', () => {
  const input = MutableState.of(false);
  const failure = new Error('replacement render');
  const destroy = jest.fn();
  class Broken extends BaseStateClosure<number> {
    protected render(): never {
      this.clearable(destroy);
      throw failure;
    }
  }
  const owner = switchMapClosure(input, (next) =>
    next ? S([Broken, undefined]) : ReactiveState.of(1),
  );
  const error = jest.fn();
  owner.value.subscribe({ error });

  input.next(true);

  expect(error.mock.calls).toEqual([[failure]]);
  expect(destroy).toHaveBeenCalledTimes(1);
  expect(getReadableClosureScope(owner).closures?.size ?? 0).toBe(0);
});

test('drains descriptor resources registered during and after teardown', () => {
  const input = MutableState.of(1);
  const cleanup = jest.fn();
  class Owner extends BaseStateClosure<number> {
    protected render() {
      return ReactiveState.of(3);
    }
    track(callback: () => void) {
      return this.clearable(callback);
    }
    late() {
      return this.map(input, (value) => value + 1);
    }
  }
  const owner = new Owner();
  owner.track(() => owner.track(() => cleanup('during')));
  owner.destroy();
  owner.track(() => cleanup('after'));

  expect(cleanup.mock.calls).toEqual([['during'], ['after']]);
  expect(() => owner.late().value).toThrow('Cannot set up a destroyed state closure.');
  expect(countStateObservers(input)).toBe(0);
  expect(getReadableClosureScope(owner).closures).toBeNull();
});

test('preserves the construction inputs and public one-shot factory', () => {
  const output = ReactiveState.of(42);
  const factory = jest.fn(() => output);
  const inputs = { factory, owned: false };
  const direct = new FactoryReadableClosure(inputs);
  const created = FactoryReadableClosure.create(factory);

  expect(direct.inputs).toBe(inputs);
  expect(created.inputs.factory).toBe(factory);
  expect(created.value.value).toBe(42);
  created.destroy();
  expect(created.value.value).toBe(42);
  expect(created.inputs.factory()).toBe(output);
});
