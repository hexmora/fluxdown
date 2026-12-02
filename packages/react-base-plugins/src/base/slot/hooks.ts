import type { SlotPluginContext } from '@fluxdown/types';

import { isPluggablesEqual, PluginBuilder } from '@fluxdown/core';
import { useDeferredUnmount, useStateOf, useStateValue, useStatic } from '@fluxdown/react-hooks';
import { identity, set } from '@fluxdown/utils';
import { useMemo } from 'react';
import { render, S } from 'stative';

import type { AnySlotPluggable, AnySlotPlugin, Slots } from './type';

export const useSlots = (pluggables: readonly AnySlotPluggable[]): Partial<Slots> => {
  const plugins = useStateOf<AnySlotPluggable[]>([...pluggables], isPluggablesEqual);

  const builder = useStatic(() =>
    render(
      S([
        PluginBuilder<AnySlotPlugin>,
        {
          plugins,
          context: S([identity<SlotPluginContext>, { plugins }]),
        },
      ]),
    ),
  );

  const instances = useStateValue(builder.value);

  useDeferredUnmount(() => builder.destroy());

  return useMemo(() => {
    const slots: Partial<Slots> = {};

    for (const instance of instances) {
      if (!instance.Component) {
        continue;
      }

      const current = slots[instance.type] ?? [];

      set(slots, [instance.type], [...current, instance]);
    }

    return slots;
  }, [instances]);
};
