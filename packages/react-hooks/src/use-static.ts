import { useRef } from 'react';

const UNINITIALIZED = Symbol('useStatic');

export const useStatic = <T>(factory: () => T): T => {
  const valueRef = useRef<T | typeof UNINITIALIZED>(UNINITIALIZED);

  if (valueRef.current === UNINITIALIZED) {
    valueRef.current = factory();
  }

  return valueRef.current;
};
