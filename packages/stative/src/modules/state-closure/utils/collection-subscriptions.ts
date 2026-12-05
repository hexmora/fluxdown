import { Subscription } from 'rxjs';

import type { StateSubscription } from '../../__internal__';

export type SubscriptionSlot = { subscription?: StateSubscription };

/** Keep active slots in connection order and consume each handle at most once. */
export class CollectionSubscriptions {
  private readonly slots = new Set<SubscriptionSlot>();

  add(slot: SubscriptionSlot, subscription: StateSubscription, stopped: boolean) {
    if (subscription.closed) {
      return;
    }

    if (stopped) {
      subscription.unsubscribe();

      return;
    }

    slot.subscription = subscription;

    this.slots.add(slot);
  }

  take(slot: SubscriptionSlot) {
    const { subscription } = slot;

    slot.subscription = undefined;

    this.slots.delete(slot);

    return subscription?.closed ? undefined : subscription;
  }

  unsubscribe() {
    const cleanup = new Subscription();

    for (const slot of this.slots) {
      const subscription = this.take(slot);

      cleanup.add(subscription);
    }

    cleanup.unsubscribe();
  }
}
