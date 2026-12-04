import type { Root as HastRoot } from 'hast';
import type { Plugin } from 'unified';

import { type IBasePluginConfig, type IPluggableConfig, PluginPriority } from '@fluxdown/types';

import { BaseRehypePlugin } from '../base';
import { RehypePluginKeys } from '../keys';
import { buildRawHast, inspectRawNodes, normalizeHastTree, type RawParserOptions } from './parser';
import { getRawParserOptions, unwrapRepairText, wrapRepairText } from './utils';

export type RawParserRehypePluginConfig = RawParserOptions;

declare global {
  interface RehypeConfigs {
    'rehype-raw-parser': IPluggableConfig<RawParserRehypePluginConfig>;
  }
}

export class RawParserRehypePlugin extends BaseRehypePlugin {
  static readonly key = RehypePluginKeys.RawParser;

  readonly config: IBasePluginConfig = {
    priority: PluginPriority.Lowest,
  };

  plugin: Plugin<[], HastRoot, HastRoot>;

  private readonly innerConfig: RawParserRehypePluginConfig | undefined;

  constructor(config?: RawParserRehypePluginConfig) {
    super();

    this.innerConfig = config
      ? {
          ...config,
          passThrough: config.passThrough ? [...config.passThrough] : config.passThrough,
        }
      : undefined;

    this.plugin = () => {
      const options = getRawParserOptions(this.innerConfig);

      const passThroughSet = new Set(options.passThrough ?? []);

      return (tree) => {
        const { hasRaw, needsNormalize } = inspectRawNodes(tree, passThroughSet);

        if (!hasRaw) {
          return needsNormalize ? normalizeHastTree(tree) : tree;
        }

        return unwrapRepairText(
          buildRawHast({ tree: wrapRepairText(tree), options, passThroughSet }),
        );
      };
    };
  }
}
