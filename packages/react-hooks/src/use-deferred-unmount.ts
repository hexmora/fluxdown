import { useEffect, useInsertionEffect, useRef } from 'react';

export const useDeferredUnmount = (callback: () => void): void => {
  const callbackRef = useRef(callback);

  const generationRef = useRef(0);

  useInsertionEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    let cleaned = false;

    generationRef.current += 1;

    return () => {
      if (cleaned) {
        return;
      }

      cleaned = true;

      const generation = ++generationRef.current;

      queueMicrotask(() => {
        if (generationRef.current === generation) {
          callbackRef.current();
        }
      });
    };
  }, []);
};
