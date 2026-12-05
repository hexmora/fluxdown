import type { StateNode } from './node';

// oxlint-disable-next-line typescript/no-extraneous-class
export class StateBatch {
  private static readonly pending = /*#__PURE__*/ new Set<StateNode>();

  private static readonly afterPublish: (() => void)[] = [];

  private static depth = 0;

  private static flushing = false;

  static get canSettle() {
    return this.flushing && this.depth === 0;
  }

  private static flush() {
    if (this.depth > 0 || this.flushing) {
      return;
    }

    let hasError = false;
    let firstError: unknown;

    const recordError = (error: unknown) => {
      if (!hasError) {
        hasError = true;

        firstError = error;
      }
    };

    this.flushing = true;

    try {
      while (this.pending.size > 0 || this.afterPublish.length > 0) {
        while (this.pending.size > 0) {
          try {
            for (const node of this.pending) {
              node.settle();

              this.pending.delete(node);
            }
          } catch (error) {
            recordError(error);
          }
        }

        if (this.afterPublish.length === 0) {
          continue;
        }

        for (const callback of this.afterPublish.splice(0)) {
          try {
            callback();
          } catch (error) {
            recordError(error);
          }
        }
      }
    } finally {
      this.flushing = false;
    }

    if (hasError) {
      throw firstError;
    }
  }

  static enqueue(node: StateNode) {
    this.pending.add(node);

    this.flush();
  }

  static dequeue(node: StateNode) {
    this.pending.delete(node);
  }

  static run<T>(runner: () => T, afterPublish?: () => void): T {
    this.depth += 1;

    try {
      const result = runner();

      if (afterPublish) {
        this.afterPublish.push(afterPublish);
      }

      return result;
    } finally {
      this.depth -= 1;

      this.flush();
    }
  }
}
