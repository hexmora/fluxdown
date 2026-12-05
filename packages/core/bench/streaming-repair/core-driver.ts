/**
 * Real reactive `<Core>` driver (following Codex's harness design) plus
 * canonical MDAST/HAST signature helpers.
 */
import type {
  CompilerConfig,
  IBasePluginConfig,
  IBlockState,
  IPluggable,
  IRemarkPlugin,
} from '@fluxdown/types';
import type { ElementContent, Parent } from 'hast';
import type { Root, RootContent } from 'mdast';
import type { Plugin } from 'unified';

import { ApplyRepairsRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/apply-repairs';
import { BaseRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/base';
import { PluginPriority } from '@fluxdown/types';
import { sortBy } from '@fluxdown/utils';
import { D, MutableState, render, S } from 'stative';

import { BaseRenderer, Core, type HastRoot } from '../../src';

type Block = IBlockState<HastRoot>;

class TreeRenderer extends BaseRenderer<HastRoot, ElementContent, Parent, Block> {
  protected renderItem(block: Block) {
    return block;
  }
}

export type ProfileId = 'default' | 'full';

export const PROFILES: Record<ProfileId, CompilerConfig> = {
  // `@fluxdown/react-base` streaming default (`indentedCode: false`, `setextHeading: false`, `tex: false`).
  default: {
    chunk: true,
    repair: true,
    repairEnding: true,
    footnote: false,
    tex: false,
    indentedCode: false,
    setextHeading: false,
  },
  // Full CommonMark + TeX + Setext + indentedCode streaming configuration.
  full: {
    chunk: true,
    repair: true,
    repairEnding: true,
    footnote: false,
    tex: true,
    indentedCode: true,
    setextHeading: true,
  },
};

export interface CoreStreamOptions {
  build: CompilerConfig;
  chunk: boolean;
  captureAst?: boolean;
  safe?: boolean;
}

export interface CoreStream {
  next(prefix: string): HastRoot[];
  astFor(sections: string[]): RootContent[];
  destroy(): void;
}

export const createCoreStream = ({
  build,
  chunk,
  captureAst = false,
  safe = false,
}: CoreStreamOptions): CoreStream => {
  const text = MutableState.of('');
  const ast = new Map<string, Root>();

  class ObserveAst extends BaseRemarkPlugin {
    static readonly key = 'remark-benchmark-capture';

    readonly config: IBasePluginConfig = { priority: PluginPriority.Lowest };

    plugin: Plugin<[], Root, Root> = () => (tree, file) => {
      ast.set(String(file.value), tree);
    };
  }

  const remarks: IPluggable<IRemarkPlugin, unknown>[] = captureAst
    ? [[ApplyRepairsRemarkPlugin, { safe }], ObserveAst]
    : [[ApplyRepairsRemarkPlugin, { safe }]];

  const mounted = render(
    S([
      Core<Block>,
      {
        Renderer: D(TreeRenderer),
        text,
        build: { ...build, chunk },
        patches: [],
        renders: [],
        remarks,
      },
    ]),
  );

  const state = mounted.value;

  return {
    next(prefix: string) {
      text.next(prefix);

      return state.value.map((block) => block.value.value);
    },
    astFor(sections: string[]) {
      return sections.flatMap((source) => {
        const tree = ast.get(source);

        if (!tree) {
          throw new Error(`Remark capture missing for section ${JSON.stringify(source)}`);
        }

        return tree.children;
      });
    },
    destroy() {
      mounted.destroy();
      text.destroy();
    },
  };
};

export const normalizeTree = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(normalizeTree);
  }

  if (value === null || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    sortBy(Object.entries(value), ([key]) => key).flatMap(([key, item]) => {
      if (key === 'position' || key === 'source') {
        return [];
      }

      const normalized = normalizeTree(item);

      return key === 'data' &&
        normalized !== null &&
        typeof normalized === 'object' &&
        Object.keys(normalized).length === 0
        ? []
        : [[key, normalized]];
    }),
  );
};

export const astSignature = (nodes: RootContent[]): string => JSON.stringify(normalizeTree(nodes));

export const renderSignature = (roots: HastRoot[]): string => {
  return JSON.stringify(
    normalizeTree(
      roots.flatMap((root) =>
        root.children.filter((node) => node.type !== 'text' || !/^\s*$/.test(node.value)),
      ),
    ),
  );
};

export const blockSignature = (root: HastRoot): string => renderSignature([root]);
