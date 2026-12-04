import type {
  IPluggable,
  IRehypePlugin,
  IRemarkPlugin,
  IRepairPlugin,
  PluginSet,
} from '@fluxdown/types';
import type { IReadableClosure } from 'stative';

import type { PluginCacheStore } from '../../../base';
import type { BlockCompilerConfig, BlockRemarksConfig } from '../../../hast';

export type SharedRemarkMode = 'base' | 'ending';

export type BlockRemarkMode = SharedRemarkMode | 'patched';

export type BlockRemarkPluginsInputs = {
  cacheStore: PluginCacheStore;

  config: IReadableClosure<BlockRemarksConfig>;

  extras: IReadableClosure<PluginSet<IPluggable<IRemarkPlugin, unknown>, RemarkConfigs>>;

  getShared: (mode: SharedRemarkMode) => IReadableClosure<IRemarkPlugin[]>;

  repairs: IReadableClosure<PluginSet<IPluggable<IRepairPlugin, unknown>, RepairConfigs>>;
};

export interface SharedRemarksParams {
  build: IReadableClosure<BlockCompilerConfig>;

  cacheStore: PluginCacheStore;

  extras: IReadableClosure<PluginSet<IPluggable<IRemarkPlugin, unknown>, RemarkConfigs>>;

  repairs: IReadableClosure<PluginSet<IPluggable<IRepairPlugin, unknown>, RepairConfigs>>;
}

export interface SharedRehypesParams {
  build: IReadableClosure<BlockCompilerConfig>;

  cacheStore: PluginCacheStore;

  extras: IReadableClosure<PluginSet<IPluggable<IRehypePlugin, unknown>, RehypeConfigs>>;
}
