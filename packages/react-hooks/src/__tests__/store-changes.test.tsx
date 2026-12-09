import { renderHook } from '@testing-library/react';
import { MutableState } from 'stative';

import { deferStoreChanges, flushStoreChanges, useStateSubscribe } from '../utils';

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
