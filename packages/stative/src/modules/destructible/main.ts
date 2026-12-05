import type { DestructibleTarget, IDestructible } from './type';

import { clearByTarget } from './exports';

export class Destructible implements IDestructible {
  private targets: DestructibleTarget[] | null = null;

  protected destroyed = false;

  protected clearable<T extends DestructibleTarget>(value: T): T {
    if (this.destroyed && !this.targets) {
      clearByTarget(value);

      return value;
    }

    this.targets ??= [];

    this.targets.push(value);

    return value;
  }

  destroy() {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;

    const { targets } = this;

    if (!targets) {
      return;
    }

    try {
      for (const target of targets) {
        clearByTarget(target);
      }
    } finally {
      this.targets = null;
    }
  }
}
