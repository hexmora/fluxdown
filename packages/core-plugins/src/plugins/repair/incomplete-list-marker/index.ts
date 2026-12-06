import type { RepairPluginRunner, RepairPluginSystemConfig } from '@fluxdown/types';
import type { List, Paragraph, Parent, RootContent } from 'mdast';

import { type IPluggableConfig, PluginPriority } from '@fluxdown/types';
import { isBoolean, last } from '@fluxdown/utils';

import { isRepairNodeType, isRepairSourceTail, isRepairTreeTail } from '../../../utils';
import { BaseRepairPlugin } from '../base';
import { RepairPluginKeys } from '../keys';
import { isIncompleteTaskMarker } from '../utils';
import { getIncompleteListParagraph, getListMarkerCutoff } from './utils';

declare global {
  interface RepairConfigs {
    'repair-incomplete-list-marker': IPluggableConfig<void>;
  }
}

interface PendingEmptyRemoval {
  parent: Parent;
  node: Paragraph | List;
}

export class IncompleteListMarkerRepairPlugin extends BaseRepairPlugin {
  static readonly key = RepairPluginKeys.IncompleteListMarker;

  override readonly config: RepairPluginSystemConfig = {
    scope: 'tail',
    ending: true,
    /*
     * Resolve list structure after tables and before inline repairs consume its source.
     */
    priority: (PluginPriority.Highest + PluginPriority.High) / 2,
  };

  private pendingStack: PendingEmptyRemoval[][] = [];

  override prepare(_node: Parent | RootContent) {
    const pending: PendingEmptyRemoval[] = [];

    this.pendingStack.push(pending);

    /*
     * Defer removing emptied tail nodes until after all tail repairs finish so the
     * preceding block is never re-exposed as the stream tail during the same pass.
     */
    return () => {
      const stackIndex = this.pendingStack.lastIndexOf(pending);

      if (stackIndex !== -1) {
        this.pendingStack.splice(stackIndex, 1);
      }

      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const { parent, node } = pending[index]!;

        if (node.children.length !== 0) {
          continue;
        }

        const offset = parent.children.lastIndexOf(node);

        if (offset !== -1) {
          parent.children.splice(offset, 1);
        }
      }
    };
  }

  private removeEmptyTailNode(
    parent: Parent | undefined,
    node: Paragraph | List,
    insertNext: (content: RootContent[], replaceCurrent?: boolean) => void,
  ): void {
    if (!parent) {
      return;
    }

    const pending = this.pendingStack.at(-1);

    if (pending) {
      pending.push({ parent, node });
    } else {
      insertNext([], true);
    }
  }

  override runner: RepairPluginRunner = ({ node, parent, parents, insertNext }) => {
    if (!isRepairTreeTail(node, parents)) {
      return;
    }

    const pendingParagraph = isRepairNodeType(node, 'heading')
      ? getIncompleteListParagraph(node, parents)
      : undefined;

    if (pendingParagraph) {
      insertNext([pendingParagraph], true);

      return;
    }

    if (isRepairNodeType(node, 'list')) {
      const item = last(node.children);

      const paragraph = item?.children[0];

      const pendingTask =
        item?.children.length === 1 &&
        paragraph?.type === 'paragraph' &&
        (isIncompleteTaskMarker(paragraph, [item]) ||
          (isBoolean(item.checked) && paragraph.children.length === 0));

      if (!item || (item.children.length !== 0 && !pendingTask)) {
        return;
      }

      node.children.pop();

      if (node.children.length === 0) {
        this.removeEmptyTailNode(parent, node, insertNext);
      }

      return;
    }

    if (!isRepairNodeType(node, 'paragraph')) {
      return;
    }

    const tail = last(node.children);

    if (!tail || tail.type !== 'text') {
      return;
    }

    const cutoff = getListMarkerCutoff(tail, node.children.length === 1);

    if (cutoff === undefined) {
      return;
    }

    if (
      /^\d{1,9}$/.test(tail.value.slice(cutoff).trim()) &&
      !isRepairSourceTail(tail, [node, ...parents])
    ) {
      return;
    }

    const value = tail.value.slice(0, cutoff);

    if (value.length === 0) {
      node.children.splice(node.children.length - 1, 1);

      if (node.children.length === 0) {
        this.removeEmptyTailNode(parent, node, insertNext);
      }

      return;
    }

    tail.value = value;
  };
}
