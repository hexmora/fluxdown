import { StateBatch } from '../__internal__';

/**
 * Publish one consistent update when the outermost synchronous batch finishes.
 * An optional callback runs after publication if the runner succeeds.
 */
export const batch = <T>(
  runner: () => T,
  afterPublish: (() => void) | undefined = undefined,
): T => {
  return StateBatch.run(runner, afterPublish);
};
