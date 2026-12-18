import type { IPluginItem } from '@fluxdown/react-base-plugins/typings';

import {
  filterDisabledBy,
  isPluginItemsEqual,
  toPluginList,
} from '@fluxdown/react-base-plugins/base';
import { castArray } from '@fluxdown/utils';
import { useInsertionEffect, useMemo, useRef } from 'react';

import { EL } from '../consts';

type PluginChannel = Exclude<keyof IPluginItem, 'config'>;

type PluginList<T extends PluginChannel> = NonNullable<IPluginItem[T]>;

const useStablePluginItems = <T extends IPluginItem | IPluginItem[]>(value: T): T => {
  const currentRef = useRef(value);

  const nextValue = isPluginItemsEqual(value, currentRef.current) ? currentRef.current : value;

  useInsertionEffect(() => {
    currentRef.current = nextValue;
  }, [nextValue]);

  return nextValue;
};

export function useMergePlugins(
  presets: IPluginItem[],
  plugins: IPluginItem | IPluginItem[] = EL,
): IPluginItem {
  const stablePresets = useStablePluginItems(presets);

  const stablePlugins = useStablePluginItems(plugins);

  return useMemo(() => {
    const items = castArray(stablePlugins);

    const getByType = <T extends PluginChannel>(type: T): PluginList<T> => {
      const extras = toPluginList(items, type);
      const defaults = filterDisabledBy(toPluginList(stablePresets, type), extras);

      return [...defaults, ...extras] as PluginList<T>;
    };

    return {
      remarks: getByType('remarks'),
      rehypes: getByType('rehypes'),
      repairs: getByType('repairs'),
      mappers: getByType('mappers'),
      renders: getByType('renders'),
      slots: getByType('slots'),
    };
  }, [stablePresets, stablePlugins]);
}
