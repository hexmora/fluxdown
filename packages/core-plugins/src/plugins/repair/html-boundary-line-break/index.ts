import type { RepairPluginRunner, RepairPluginSystemConfig } from '@fluxdown/types';
import type { Html } from 'mdast';

import { type IPluggableConfig, PluginPriority } from '@fluxdown/types';
import { nth } from '@fluxdown/utils';

import { BaseRepairPlugin } from '../base';
import { RepairPluginKeys } from '../keys';

declare global {
  interface RepairConfigs {
    'repair-html-boundary-line-break': IPluggableConfig<void>;
  }
}

export class HtmlBoundaryLineBreakRepairPlugin extends BaseRepairPlugin {
  static readonly key = RepairPluginKeys.HtmlBoundaryLineBreak;

  private static readonly trailingLineEnding = /(?:\r\n|\n|\r)$/;

  override readonly config: RepairPluginSystemConfig = {
    ending: false,
    allows: 'html',
    priority: PluginPriority.Default,
  };

  override runner: RepairPluginRunner = ({ node, parent, index }) => {
    if (node.type !== 'html' || !parent || index === undefined || index === 0) {
      return;
    }

    const previous = nth(parent.children, index - 1);

    if (
      previous?.type !== 'text' ||
      !HtmlBoundaryLineBreakRepairPlugin.trailingLineEnding.test(previous.value)
    ) {
      return;
    }

    const value = previous.value.replace(HtmlBoundaryLineBreakRepairPlugin.trailingLineEnding, '');
    const lineBreak: Html = { type: 'html', value: '<br />' };

    if (value.length === 0) {
      parent.children.splice(index - 1, 1, lineBreak);

      return;
    }

    previous.value = value;
    parent.children.splice(index, 0, lineBreak);
  };
}
