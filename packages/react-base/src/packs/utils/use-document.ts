import { useDeferredUnmount } from '@fluxdown/react-hooks';
import { useInsertionEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { DocumentInputs, DocumentOwner } from './document';

import { createDocument } from './document';

const subscribe = () => () => {};
const getClientSnapshot = () => false;
const getServerSnapshot = () => true;

export const CommitDocument = ({ update }: { update: () => void }) => {
  useLayoutEffect(update, [update]);

  return null;
};

export const useDocument = (inputs: DocumentInputs) => {
  // Only used to omit `<CommitDocument>` during SSR/hydration snapshots so `renderToString`
  // never emits a `useLayoutEffect` server warning while client mounts stay single-commit.
  const isServerSnapshot = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  // Lazily create the document owner without evaluating `.value` in `FluxdownBase` render.
  // `memo(DocumentContent)` evaluates `slots.value` and `core.value` on demand when React
  // enters child reconciliation, giving a single-commit initial mount with StrictMode safety.
  const [document, setDocument] = useState<DocumentOwner>(() => createDocument(inputs));
  const owner = useRef<DocumentOwner | null>(null);

  useInsertionEffect(() => {
    if (!owner.current && !document.closed) {
      owner.current = document;
      document.commit();
    }
  }, [document]);

  const update = () => {
    if (owner.current && !owner.current.closed) {
      owner.current.update(inputs);

      return;
    }

    if (!document.closed) {
      owner.current = document;
      document.commit();
      document.update(inputs);

      return;
    }

    // Recovery path (e.g., React 19 `<Activity>` hidden -> visible after deferred unmount):
    // recreate a live document owner synchronously in layout commit before paint.
    const next = createDocument(inputs);

    try {
      void next.core.value.value;
      void next.slots.value.value;
    } catch (error) {
      next.destroy();

      throw error;
    }

    next.commit();
    owner.current = next;
    setDocument(next);
  };

  useDeferredUnmount(() => {
    const current = owner.current;
    owner.current = null;

    current?.destroy();
  });

  return {
    current: document,
    owner,
    update: isServerSnapshot ? null : update,
  };
};
