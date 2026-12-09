import { useEffect, useInsertionEffect, useRef } from 'react';

export const useDeferredUnmount = (callback: () => void): void => {
  const callbackRef = useRef(callback);

  const generationRef = useRef(0);

  useInsertionEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    generationRef.current += 1;

    return () => {
      const generation = ++generationRef.current;

      queueMicrotask(() => {
        if (generationRef.current === generation) {
          callbackRef.current();
        }
      });
    };
  }, []);
};
