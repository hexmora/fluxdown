import type { IReactiveState } from 'stative';

import { useCallback } from 'react';
import { observeState } from 'stative';

import { cancelStoreChange, notifyStoreChange } from './store-changes';

export const useStateSubscribe = <T>(state: IReactiveState<T>) =>
  useCallback(
    (onStoreChange: () => void) => {
      let active = false;

      const notify = () => {
        if (active) {
          onStoreChange();
        }
      };

      const subscription = observeState(state, () => {
        if (!active) {
          return;
        }

        notifyStoreChange(notify);
      });

      active = true;

      return () => {
        if (!active) {
          return;
        }

        active = false;

        cancelStoreChange(notify);

        subscription.unsubscribe();
      };
    },
    [state],
  );
