type StoreChangeFunction = () => void;

let deferDepth = 0;

let flushScheduled = false;

let flushing = false;

let pendingStoreChanges = new Set<StoreChangeFunction>();

let activeDrain: Set<StoreChangeFunction> | null = null;

const runScheduledFlush = () => {
  flushScheduled = false;

  flushStoreChanges();
};

const scheduleFlush = () => {
  if (flushScheduled) {
    return;
  }

  flushScheduled = true;

  queueMicrotask(runScheduledFlush);
};

export const flushStoreChanges = () => {
  if (deferDepth > 0 || flushing) {
    if (pendingStoreChanges.size > 0) {
      scheduleFlush();
    }

    return;
  }

  if (pendingStoreChanges.size === 0) {
    return;
  }

  const drain = pendingStoreChanges;

  pendingStoreChanges = new Set();

  activeDrain = drain;

  flushing = true;

  try {
    while (drain.size > 0) {
      const next = drain.values().next().value;

      if (!next) {
        break;
      }

      drain.delete(next);

      next();
    }
  } catch (error) {
    if (drain.size > 0) {
      const merged = new Set<StoreChangeFunction>(drain);

      for (const item of pendingStoreChanges) {
        merged.add(item);
      }

      pendingStoreChanges = merged;
    }

    if (pendingStoreChanges.size > 0) {
      scheduleFlush();
    }

    throw error;
  } finally {
    activeDrain = null;

    flushing = false;
  }

  if (pendingStoreChanges.size > 0) {
    scheduleFlush();
  }
};

const scheduleStoreChange = (storeChange: StoreChangeFunction) => {
  pendingStoreChanges.add(storeChange);

  scheduleFlush();
};

export const cancelStoreChange = (storeChange: StoreChangeFunction) => {
  pendingStoreChanges.delete(storeChange);

  activeDrain?.delete(storeChange);
};

export const notifyStoreChange = (storeChange: StoreChangeFunction) => {
  if (deferDepth > 0) {
    scheduleStoreChange(storeChange);

    return;
  }

  cancelStoreChange(storeChange);

  storeChange();
};

export const deferStoreChanges = (update: () => void) => {
  deferDepth += 1;

  try {
    update();
  } finally {
    deferDepth -= 1;
  }
};
