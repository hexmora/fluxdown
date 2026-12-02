import { createContext } from 'react';

import type { ComposedSlots, SlotFallbackContextValue } from './type';

export const SlotFallbackContext = /*#__PURE__*/ createContext<SlotFallbackContextValue | null>(
  null,
);

export const SlotsContext = /*#__PURE__*/ createContext<Partial<ComposedSlots> | null>(null);
