/**
 * @jsxImportSource stative
 */

import type { IRehypePlugin, IRemarkPlugin } from '@fluxdown/types';

import { isEmpty, isEqual } from '@fluxdown/utils';
import {
  D,
  type IReadableClosure,
  once,
  useCreate,
  useMap,
  useShared,
  useSwitchMap,
} from 'stative';

import type { BlockCompilerConfig, BlockRemarksConfig } from '../../../hast';
import type {
  BlockRemarkMode,
  BlockRemarkPluginsInputs,
  SharedRehypesParams,
  SharedRemarkMode,
  SharedRemarksParams,
} from './type';

import { PluginBuilder } from '../../../base';
import { RehypePluggables } from '../rehype-pluggables';
import { RemarkPlugins } from '../remark-plugins';

export * from './type';

interface SharedRemarksConfigParams {
  config: BlockCompilerConfig;

  repairEnding: boolean;
}

interface BlockRemarksFactoryParams {
  config: IReadableClosure<BlockRemarksConfig>;
}

const toSharedRemarksConfig = ({
  config,
  repairEnding,
}: SharedRemarksConfigParams): BlockRemarksConfig => {
  return { ...config, repairEnding, patches: [] };
};

const getBlockRemarkMode = (config: BlockRemarksConfig): BlockRemarkMode => {
  if (!isEmpty(config.patches)) {
    return 'patched';
  }

  return config.repairEnding ? 'ending' : 'base';
};

export const BlockRemarkPlugins = /*#__PURE__*/ once(function BlockRemarkPlugins({
  cacheStore,
  config,
  extras,
  getShared,
  repairs,
}: BlockRemarkPluginsInputs): IReadableClosure<IRemarkPlugin[]> {
  const mode = useMap(config, getBlockRemarkMode);

  return useSwitchMap<IReadableClosure<BlockRemarkMode>, IRemarkPlugin[]>(mode, (currentMode) => {
    if (currentMode !== 'patched') {
      return getShared(currentMode);
    }

    return (
      <RemarkPlugins cacheStore={D(cacheStore)} config={config} extras={extras} repairs={repairs} />
    );
  });
});

export const useSharedRemarks = ({ build, cacheStore, extras, repairs }: SharedRemarksParams) => {
  const baseConfig = useMap(
    build,
    (config) => toSharedRemarksConfig({ config, repairEnding: false }),
    isEqual,
  );

  const endingConfig = useMap(
    build,
    (config) => toSharedRemarksConfig({ config, repairEnding: true }),
    isEqual,
  );

  const getShared = useShared<SharedRemarkMode, IRemarkPlugin[]>((mode) => (
    <RemarkPlugins
      cacheStore={D(cacheStore)}
      config={mode === 'ending' ? endingConfig : baseConfig}
      extras={extras}
      repairs={repairs}
    />
  ));

  return ({ config }: BlockRemarksFactoryParams) => (
    <BlockRemarkPlugins
      cacheStore={D(cacheStore)}
      config={config}
      extras={extras}
      getShared={D(getShared)}
      repairs={repairs}
    />
  );
};

export const useSharedRehypes = ({ build, cacheStore, extras }: SharedRehypesParams) => {
  const pluggables = useCreate(<RehypePluggables config={build} extras={extras} />);

  const getShared = useShared<IRehypePlugin[]>(() => (
    <PluginBuilder<IRehypePlugin> cacheStore={D(cacheStore)} plugins={pluggables} />
  ));

  return () => getShared();
};
