import { useDeferredUnmount } from '@fluxdown/react-hooks';
import { useInsertionEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { DocumentInputs } from './document';

import { createDocument } from './document';

const subscribe = () => () => {};
const getClientSnapshot = () => false;
const getServerSnapshot = () => true;

export const CommitDocument = ({ update }: { update: () => void }) => {
  useLayoutEffect(update, [update]);

  return null;
};

export const useDocument = (inputs: DocumentInputs) => {
  const needsServerSnapshot = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  // The server and the hydration pass need markup before layout effects can run.
  const [serverDocument] = useState(() => (needsServerSnapshot ? createDocument(inputs) : null));
  const [committed, setCommitted] = useState<typeof serverDocument>(null);
  const owner = useRef<typeof serverDocument>(null);

  useInsertionEffect(() => {
    owner.current ??= serverDocument;
  }, [serverDocument]);

  const update = () => {
    if (owner.current) {
      owner.current.update(inputs);

      return;
    }

    const next = createDocument(inputs);

    try {
      // Initialize both lazy graphs before React renders their subscribers.
      void next.core.value.value;
      void next.slots.value.value;
    } catch (error) {
      next.destroy();

      throw error;
    }

    owner.current = next;
    setCommitted(next);
  };

  useDeferredUnmount(() => {
    const current = owner.current;
    owner.current = null;

    current?.destroy();
  });

  return {
    current: committed ?? serverDocument,
    owner,
    update: needsServerSnapshot ? null : update,
  };
};
