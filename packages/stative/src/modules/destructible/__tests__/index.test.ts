import { Subscription } from 'rxjs';

import type { DestructibleTarget } from '..';

import { Destructible } from '..';

class TestDestructible extends Destructible {
  track<T extends DestructibleTarget>(value: T): T {
    return this.clearable(value);
  }
}

describe('Destructible', () => {
  test('clears targets added during teardown in the same pass', () => {
    const owner = new TestDestructible();
    const calls: string[] = [];

    owner.track(() => {
      calls.push('first');

      owner.track(() => calls.push('added'));
    });

    owner.track(() => calls.push('second'));

    owner.destroy();
    owner.destroy();

    expect(calls).toEqual(['first', 'second', 'added']);
  });

  test('retains the existing error boundary and does not repeat failed teardown', () => {
    const owner = new TestDestructible();
    const later = jest.fn();
    const pending = new Subscription();
    const unsubscribe = jest.spyOn(pending, 'unsubscribe');
    const error = new Error('teardown');

    owner.track(() => {
      throw error;
    });

    owner.track(pending);
    owner.track(later);

    expect(() => owner.destroy()).toThrow(error);
    expect((owner as unknown as { targets: unknown }).targets).toBeNull();
    expect(() => owner.destroy()).not.toThrow();
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(later).not.toHaveBeenCalled();
  });

  test('returns and clears a tracked value with the owner', () => {
    const owner = new TestDestructible();
    const target = { destroy: jest.fn() };

    expect(owner.track(target)).toBe(target);

    owner.destroy();
    owner.destroy();

    expect(target.destroy).toHaveBeenCalledTimes(1);
  });

  test('immediately clears a target registered after destruction', () => {
    const owner = new TestDestructible();
    const target = { destroy: jest.fn() };

    owner.destroy();

    expect(owner.track(target)).toBe(target);
    expect(target.destroy).toHaveBeenCalledTimes(1);

    owner.destroy();
    expect(target.destroy).toHaveBeenCalledTimes(1);
  });

  test('propagates a late cleanup error from registration and does not keep the target', () => {
    const owner = new TestDestructible();
    const failure = new Error('late cleanup');
    const cleanup = jest.fn(() => {
      throw failure;
    });

    owner.destroy();

    expect(() => owner.track(cleanup)).toThrow(failure);
    expect((owner as unknown as { targets: unknown }).targets).toBeNull();
    expect(() => owner.destroy()).not.toThrow();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
