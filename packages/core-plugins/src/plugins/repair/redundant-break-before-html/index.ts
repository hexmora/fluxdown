import type { RepairPluginRunner, RepairPluginSystemConfig } from '@fluxdown/types';

import { type IPluggableConfig, PluginPriority } from '@fluxdown/types';
import { nth } from '@fluxdown/utils';

import { BaseRepairPlugin } from '../base';
import { RepairPluginKeys } from '../keys';

declare global {
  interface RepairConfigs {
    'repair-redundant-break-before-html': IPluggableConfig<void>;
  }
}

export class RedundantBreakBeforeHtmlRepairPlugin extends BaseRepairPlugin {
  static readonly key = RepairPluginKeys.RedundantBreakBeforeHtml;

  override readonly config: RepairPluginSystemConfig = {
    ending: false,
    allows: 'html',
    priority: PluginPriority.Default,
  };

  override runner: RepairPluginRunner = ({ node, parent, index }) => {
    if (
      node.type !== 'html' ||
      !parent ||
      index === undefined ||
      index === 0 ||
      nth(parent.children, index - 1)?.type !== 'break'
    ) {
      return;
    }

    parent.children.splice(index - 1, 1);
  };
}
