import { setImmediate } from 'node:timers/promises';

/** Give V8 separate jobs to clear WeakRefs and avoid pinning a previous dereference. */
export async function collectedByGc(...refs: readonly WeakRef<object>[]): Promise<boolean> {
  if (!globalThis.gc) {
    throw new Error('Run Node with --expose-gc.');
  }

  for (let attempt = 0; attempt < 12; attempt++) {
    await setImmediate();
    globalThis.gc();
    await setImmediate();

    if (refs.every((ref) => ref.deref() === undefined)) {
      return true;
    }
  }

  return false;
}
