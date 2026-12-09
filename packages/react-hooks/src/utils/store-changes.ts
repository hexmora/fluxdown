type StoreChangeFunction = () => void;

let deferDepth = 0;

let flushScheduled = false;

let pendingStoreChanges = new Set<StoreChangeFunction>();

export const flushStoreChanges = () => {
  flushScheduled = false;

  const storeChanges = pendingStoreChanges;

  pendingStoreChanges = new Set();

  for (const storeChange of storeChanges) {
    storeChange();
  }
};

const scheduleStoreChange = (storeChange: StoreChangeFunction) => {
  pendingStoreChanges.add(storeChange);

  if (flushScheduled) {
    return;
  }

  flushScheduled = true;

  queueMicrotask(flushStoreChanges);
};

export const notifyStoreChange = (storeChange: StoreChangeFunction) => {
  if (deferDepth > 0) {
    scheduleStoreChange(storeChange);

    return;
  }

  cancelStoreChange(storeChange);

  storeChange();
};

export const cancelStoreChange = (storeChange: StoreChangeFunction) => {
  pendingStoreChanges.delete(storeChange);
};

export const deferStoreChanges = (update: () => void) => {
  deferDepth += 1;

  try {
    update();
  } finally {
    deferDepth -= 1;
  }
};
