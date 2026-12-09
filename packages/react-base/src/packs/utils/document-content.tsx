import type { Slots } from '@fluxdown/react-base-plugins/base';
import type { GetPropsFunction } from '@fluxdown/react-base-plugins/typings';

import { SlotsContext, useComposedSlots } from '@fluxdown/react-base-plugins/base';
import { useStateValue } from '@fluxdown/react-hooks';
import { set } from '@fluxdown/utils';
import { memo, useCallback, useMemo } from 'react';

import type { createDocument } from './document';

import { RootReconciler } from '../../components';
import { RenderProvider } from '../../context';

const selectConverter = (converter?: GetPropsFunction | null) =>
  typeof converter === 'function' ? true : converter;

// Sync contract with `@fluxdown/react-base-plugins` (`SlotProvider` / `useSlots`):
// Grouping `instances` by `instance.type` and passing them to `useComposedSlots` + `SlotsContext`
// mirrors `packages/react-base-plugins/src/base/slot/hooks.ts` and `components/slot-provider`.
// Keep slot grouping/composition semantics aligned if `@fluxdown/react-base-plugins` changes.
export const DocumentContent = /*#__PURE__*/ memo(function DocumentContent({
  document: { core, getProps, slots },
}: {
  document: ReturnType<typeof createDocument>;
}) {
  const instances = useStateValue(slots.value);
  const grouped = useMemo(() => {
    const byType: Partial<Slots> = {};

    for (const instance of instances) {
      if (instance.Component) {
        set(byType, [instance.type], [...(byType[instance.type] ?? []), instance]);
      }
    }

    return byType;
  }, [instances]);

  const composed = useComposedSlots(grouped);
  const converter = useStateValue(getProps, selectConverter);
  const convert = useCallback<GetPropsFunction>((node) => getProps.value?.(node) ?? {}, [getProps]);

  return (
    <SlotsContext.Provider value={composed}>
      <RenderProvider value={{ getProps: converter === true ? convert : converter }}>
        <RootReconciler>{core.value}</RootReconciler>
      </RenderProvider>
    </SlotsContext.Provider>
  );
});
