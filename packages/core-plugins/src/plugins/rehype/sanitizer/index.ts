import type { Root as HastRoot } from 'hast';
import type { Plugin } from 'unified';

import { type IBasePluginConfig, type IPluggableConfig, PluginPriority } from '@fluxdown/types';
import { cloneDeep } from '@fluxdown/utils';
import rehypeSanitize from 'rehype-sanitize';

import type { SanitizerRehypePluginConfig } from './type';

import { BaseRehypePlugin } from '../base';
import { RehypePluginKeys } from '../keys';
import {
  createSchema,
  filterProperties,
  pruneBlockedElements,
  restoreFootnoteLinks,
} from './utils';

export type { SanitizerRehypePluginConfig } from './type';

declare global {
  interface RehypeConfigs {
    'rehype-sanitizer': IPluggableConfig<SanitizerRehypePluginConfig>;
  }
}

export class SanitizerRehypePlugin extends BaseRehypePlugin {
  static readonly key = RehypePluginKeys.Sanitizer;

  readonly config: IBasePluginConfig = {
    priority: PluginPriority.Lowest,
  };

  plugin: Plugin<[], HastRoot, HastRoot>;

  private readonly innerConfig: SanitizerRehypePluginConfig;

  constructor(config: SanitizerRehypePluginConfig = {}) {
    super();

    this.innerConfig = cloneDeep(config);
    this.plugin = () => {
      const schema = createSchema(this.innerConfig);

      // The schema's protocol check is case-sensitive. Apply the normalized
      // policy to the surviving attributes in one pass instead.
      const sanitize = rehypeSanitize({ ...schema, protocols: {} });

      return (tree) => {
        const sanitized = sanitize(pruneBlockedElements(tree, schema));

        filterProperties(sanitized, schema);
        restoreFootnoteLinks(sanitized, schema);

        return sanitized;
      };
    };
  }
}
