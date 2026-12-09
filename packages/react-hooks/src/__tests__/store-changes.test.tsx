import { renderHook } from '@testing-library/react';
import { MutableState } from 'stative';

import {
  cancelStoreChange,
  deferStoreChanges,
  flushStoreChanges,
  notifyStoreChange,
  useStateSubscribe,
} from '../utils';

test('delivers one notification for a burst of deferred updates', async () => {
  const state = MutableState.of(0);
  const { result } = renderHook(() => useStateSubscribe(state));
  const notify = jest.fn(() => state.value);
  const unsubscribe = result.current(notify);

  deferStoreChanges(() => {
    for (let update = 1; update <= 100; update += 1) {
      state.next(update);
    }
  });

  await Promise.resolve();

  expect(notify).toHaveBeenCalledTimes(1);
  expect(notify).toHaveReturnedWith(100);

  unsubscribe();
});

test('folds a pending notification into an immediate one and cancels it on unsubscribe', async () => {
  const state = MutableState.of(0);
  const observe = jest.spyOn(state, 'observe');
  const { result } = renderHook(() => useStateSubscribe(state));
  const notify = jest.fn(() => state.value);
  const unsubscribe = result.current(notify);
  const unsubscribeState = jest.spyOn(observe.mock.results[0].value, 'unsubscribe');

  deferStoreChanges(() => state.next(1));
  state.next(2);
  flushStoreChanges();

  expect(notify).toHaveBeenCalledTimes(1);
  expect(notify).toHaveReturnedWith(2);

  deferStoreChanges(() => state.next(3));
  unsubscribe();
  unsubscribe();
  await Promise.resolve();

  expect(unsubscribeState).toHaveBeenCalledTimes(1);
  expect(notify).toHaveBeenCalledTimes(1);
});

test('an immediate notification consumes its queued predecessor', () => {
  const notify = jest.fn();

  deferStoreChanges(() => notifyStoreChange(notify));
  notifyStoreChange(notify);
  flushStoreChanges();

  expect(notify).toHaveBeenCalledTimes(1);
});

test('preserves original FIFO order when a head listener throws after queuing a new tail', () => {
  const order: string[] = [];

  deferStoreChanges(() => {
    notifyStoreChange(() => {
      order.push('A');
      deferStoreChanges(() => notifyStoreChange(() => order.push('C')));

      throw new Error('listener failed');
    });

    notifyStoreChange(() => order.push('B'));
  });

  expect(() => flushStoreChanges()).toThrow('listener failed');

  flushStoreChanges();

  expect(order).toEqual(['A', 'B', 'C']);
});

test('cancelling a callback during a drain prevents it from running or being requeued after an exception', () => {
  const cancelled = jest.fn();

  deferStoreChanges(() => {
    notifyStoreChange(() => {
      cancelStoreChange(cancelled);

      throw new Error('listener failed');
    });

    notifyStoreChange(cancelled);
  });

  expect(() => flushStoreChanges()).toThrow('listener failed');

  flushStoreChanges();

  expect(cancelled).not.toHaveBeenCalled();
});

test('guards against re-entrant flushStoreChanges calls during an active drain', () => {
  const order: string[] = [];

  deferStoreChanges(() => {
    notifyStoreChange(() => {
      order.push('first');
      flushStoreChanges();
      order.push('first-end');
    });

    notifyStoreChange(() => {
      order.push('second');
    });
  });

  flushStoreChanges();

  expect(order).toEqual(['first', 'first-end', 'second']);
});
