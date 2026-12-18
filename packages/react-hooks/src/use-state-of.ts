import type { Distinctor, IReactiveState } from 'stative';

import { useEffect, useInsertionEffect, useRef } from 'react';
import { MutableState } from 'stative';

import { useDeferredUnmount } from './use-deferred-unmount';
import { useStatic } from './use-static';
import { deferStoreChanges, flushStoreChanges } from './utils';

export const useStateOf = <T>(
  value: T,
  distinctor: Distinctor<T> = Object.is,
): IReactiveState<T> => {
  const distinctorRef = useRef(distinctor);

  useInsertionEffect(() => {
    distinctorRef.current = distinctor;
  }, [distinctor]);

  const state = useStatic(
    () =>
      new MutableState({
        initial: value,
        distinctor: (from, to) => distinctorRef.current(from, to),
      }),
  );

  useEffect(flushStoreChanges);

  if (!state.closed && !distinctor(state.value, value)) {
    deferStoreChanges(() => state.next(value));
  }

  useDeferredUnmount(() => state.destroy());

  return state;
};
