import type { DestructibleTarget } from '..';

import {
  BaseStateClosure,
  D,
  Destructible,
  mapEachClosure,
  mapKeyedClosure,
  MutableState,
  once,
  ReactiveState,
  render,
  S,
  switchMapClosure,
  switchMapState,
} from '..';
import { collectedByGc } from '../../../../scripts/testing/gc';
import { StateNode, StateObservers } from '../modules/__internal__';

const testWithGc = globalThis.gc ? test : test.skip;

testWithGc.each([false, true])(
  'releases once inputs with retained handles (destroyed=%s)',
  async (destroyed) => {
    const Component = once(({ input }: { input: number[] }) => ReactiveState.of(input.length));
    const install = () => {
      const handles = [];
      const refs = [];
      for (let i = 0; i < 30; i++) {
        const input = [i];
        const handle = render(S([Component, { input: D(input) }]));
        expect(handle.value.value).toBe(1);
        if (destroyed) {
          handle.destroy();
        }
        refs.push(new WeakRef(input));
        handles.push(handle);
      }
      return { handles, refs };
    };
    const { handles, refs } = install();
    expect(await collectedByGc(...refs)).toBe(true);
    for (const handle of handles) {
      expect(handle.value.value).toBe(1);
      handle.destroy();
    }
  },
);

testWithGc.each(['positional', 'keyed'] as const)(
  'collects removed native subscriptions while the %s list is still open',
  async (kind) => {
    const input = MutableState.of<number[]>([]);

    class Item extends BaseStateClosure<number[]> {
      protected override get mode() {
        return 'owned' as const;
      }

      protected render() {
        return MutableState.of([1]);
      }
    }

    const mapper = () => S([Item, undefined]);
    const list =
      kind === 'positional' ? mapEachClosure(input, mapper) : mapKeyedClosure(input, mapper);
    const listener = list.value.subscribe(() => {});

    const churn = () => {
      const add = jest.spyOn(StateObservers.prototype, 'add');
      try {
        for (let index = 0; index < 20; index++) {
          input.next([index]);
          expect(list.value.value).toEqual([[1]]);
          input.next([]);
        }
        return add.mock.results.map(({ value }) => new WeakRef(value));
      } finally {
        add.mockRestore();
      }
    };

    try {
      const refs = churn();
      expect(refs.length).toBeGreaterThanOrEqual(20);
      expect(await collectedByGc(...refs)).toBe(true);
      expect(listener.closed).toBe(false);
      expect(list.value.value).toEqual([]);
    } finally {
      list.destroy();
      input.destroy();
    }
  },
);

testWithGc(
  'collects retired dynamic states and values while both selectors remain active',
  async () => {
    const input = MutableState.of<MutableState<number[]> | null>(null);
    const empty = MutableState.of<number[]>([]);
    const select = (value: MutableState<number[]> | null) => value ?? empty;
    const state = switchMapState(input, select, ([, value]) => value.length);
    const closure = switchMapClosure(input, select);
    const listener = closure.value.subscribe(() => {});
    const refs: WeakRef<object>[] = [];

    const switchBranches = () => {
      expect(state.value).toBe(0);

      for (let index = 0; index < 20; index++) {
        const payload = [index];
        const branch = MutableState.of(payload);
        refs.push(new WeakRef(branch), new WeakRef(payload));
        input.next(branch);
        expect(state.value).toBe(1);
        expect(closure.value.value).toBe(payload);
        const node = StateNode.peek(branch);
        if (!node) {
          throw new Error('The active branch must have an ordering node.');
        }
        refs.push(new WeakRef(node));
        input.next(null);
      }
    };

    try {
      switchBranches();
      expect(await collectedByGc(...refs)).toBe(true);
      expect(listener.closed).toBe(false);
      expect(state.value).toBe(0);
    } finally {
      state.destroy();
      closure.destroy();
      input.destroy();
      empty.destroy();
    }
  },
);

testWithGc('collects abandoned cleanup captures after an owner propagates a failure', async () => {
  class Owner extends Destructible {
    track(target: DestructibleTarget) {
      return this.clearable(target);
    }
  }

  const owner = new Owner();
  const failure = new Error('teardown failure');
  owner.track(() => {
    throw failure;
  });
  const abandoned = (() => {
    const payload = [1, 2, 3];
    owner.track(() => payload.fill(0));
    return new WeakRef(payload);
  })();

  expect(() => owner.destroy()).toThrow(failure);
  expect(await collectedByGc(abandoned)).toBe(true);
  expect(() => owner.destroy()).not.toThrow();
});
