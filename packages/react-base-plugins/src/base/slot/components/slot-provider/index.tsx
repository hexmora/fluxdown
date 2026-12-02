import { memo } from 'react';

import type { SlotProviderProps } from './type';

import { SlotsContext } from '../../context';
import { useComposedSlots, useSlots } from '../../hooks';

export * from './type';

export const SlotProvider = /*#__PURE__*/ memo(function SlotProvider({
  children,
  plugins,
}: SlotProviderProps) {
  const slots = useSlots(plugins);

  const composedSlots = useComposedSlots(slots);

  return <SlotsContext.Provider value={composedSlots}>{children}</SlotsContext.Provider>;
});
