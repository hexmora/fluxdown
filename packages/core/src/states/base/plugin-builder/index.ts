import type { IPluggable, IPluginWithConfig } from '@fluxdown/types';
import type { IDestructible } from 'stative';

import { cacheDiffMap, reverse } from '@fluxdown/utils';
import { batch, useClearable, useCurrent } from 'stative';

import type { PluginCacheStore } from './exports';
import type { PluginBuilderInputs } from './type';

import {
  buildPluggables,
  isPluggableEnabled,
  isPluggableEqual,
  preparePluggables,
  sortPluginInstances,
} from './exports';
import { isPrivatePluggableEqual } from './utils';

export * from './exports';
export * from './type';

const releasePlugins = (
  instances: (IPluginWithConfig & IDestructible)[],
  cacheStore?: PluginCacheStore,
) => {
  let failure: { error: unknown } | undefined;

  for (const instance of instances) {
    try {
      if (cacheStore) {
        cacheStore.release(instance);
      } else {
        instance.destroy();
      }
    } catch (error) {
      failure ??= { error };
    }
  }

  if (failure) {
    throw failure.error;
  }
};

export function PluginBuilder<T extends IPluginWithConfig & IDestructible>({
  plugins,
  sort = true,
  context,
  cacheStore,
}: PluginBuilderInputs<T>): T[] {
  const state = useCurrent(() => {
    const instances: T[] = [];

    const pluggables: IPluggable<T, unknown>[] = [];

    return {
      instances,
      pluggables,
      cacheStore,
      destroyed: false,
      destroy() {
        const previous = this.instances;

        this.destroyed = true;

        this.instances = [];

        this.pluggables = [];

        releasePlugins(previous, this.cacheStore);
      },
    };
  });

  useClearable(state);

  const previousStore = state.cacheStore;
  const acquired: T[] = [];
  const retired: T[] = [];
  const pluggables: IPluggable<T, unknown>[] = [];

  const isEqual = cacheStore ? isPrivatePluggableEqual : isPluggableEqual;

  let instances: T[];
  let published: T[];

  try {
    const previousEntries =
      previousStore === cacheStore
        ? state.pluggables.map((pluggable, index): [IPluggable<T, unknown>, T] => [
            pluggable,
            state.instances[index],
          ])
        : [];

    if (previousStore !== cacheStore) {
      retired.push(...state.instances);
    }

    instances = cacheDiffMap({
      prev: previousEntries,
      current:
        context === undefined
          ? plugins.filter(isPluggableEnabled)
          : preparePluggables(plugins, context),
      mapper: (pluggable) => {
        const instance = cacheStore ? cacheStore.build(pluggable) : buildPluggables(pluggable);

        acquired.push(instance);

        pluggables.push(pluggable);

        return instance;
      },
      comparer: (previous, current) => {
        if (!isEqual(previous, current)) {
          return false;
        }

        pluggables.push(previous);

        return true;
      },
      teardown: (instance) => retired.push(instance),
    });

    published = sort ? sortPluginInstances(instances) : [...instances];
  } catch (error) {
    try {
      releasePlugins(reverse(acquired), cacheStore);
    } catch {
      // A build failure takes precedence over errors releasing unpublished instances.
    }

    throw error;
  }

  if (state.destroyed) {
    releasePlugins(reverse(acquired), cacheStore);

    return [];
  }

  state.instances = instances;

  state.pluggables = pluggables;

  state.cacheStore = cacheStore;

  if (retired.length > 0) {
    // A throwing destructor must leave the observable publication aligned with ownership.
    return batch(
      () => published,
      () => releasePlugins(retired, previousStore),
    );
  }

  return published;
}
