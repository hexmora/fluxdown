import type { IRepairPlugin, RepairPluginCleanup, RepairPluginRunner } from '@fluxdown/types';
import type { OmitWithType } from '@fluxdown/utils';
import type { Parent, Root, RootContent } from 'mdast';

import {
  processMdast,
  type ProcessMdastParams,
  type ProcessMdastRunnerParams,
} from '@fluxdown/mdast';
import { PluginPriority } from '@fluxdown/types';
import { has, isEmpty, isFunction, sortBy } from '@fluxdown/utils';

import { enterOpenRepairPhrasingPass } from './open-phrasing';
import { RepairSourceTracker } from './source';

type RepairProcessOptions<T extends Parent | RootContent> = OmitWithType<
  ProcessMdastParams<T>,
  'node' | 'runner'
>;

const getPluginName = (plugin: IRepairPlugin) => {
  return plugin.constructor?.name ?? 'Unnamed';
};

interface RepairPluginExecution<T extends Parent | RootContent> {
  /**
   * Repair plugin being executed.
   */
  plugin: IRepairPlugin;

  /**
   * Root node for the current repair pass.
   */
  node: T;

  /**
   * Whether plugin errors should be swallowed and logged.
   * @default true
   */
  safe?: boolean;
}

export type RunRepairPluginParams<T extends Parent | RootContent> = RepairPluginExecution<T> &
  RepairProcessOptions<T>;

interface ExecuteRunnerParams<T extends Parent | RootContent> {
  original: RepairPluginRunner;

  plugin: IRepairPlugin;

  node: T;

  safe: boolean;

  options: RepairProcessOptions<T>;

  processOptions: RepairProcessOptions<T>;
}

const resolveTraverseOptions = <T extends Parent | RootContent>(
  processOptions: RepairProcessOptions<T>,
  pluginConfig: IRepairPlugin['config'],
): RepairProcessOptions<T> => {
  const options: RepairProcessOptions<T> = isEmpty(processOptions) ? {} : { ...processOptions };

  if (has(pluginConfig, 'allows')) {
    options.allows = pluginConfig.allows;
  }

  if (has(pluginConfig, 'order')) {
    options.order = pluginConfig.order;
  }

  if (has(pluginConfig, 'rightFirst')) {
    options.rightFirst = pluginConfig.rightFirst;
  }

  if (has(pluginConfig, 'scope')) {
    options.scope = pluginConfig.scope;
  }

  const tailOnly =
    options.scope === 'tail' && (options.order ?? 'pre') === 'pre' && !options.rightFirst;

  options.scope = tailOnly ? 'tail' : 'tree';

  return options;
};

const executeRunner = <T extends Parent | RootContent>({
  original,
  plugin,
  node,
  safe,
  options,
  processOptions,
}: ExecuteRunnerParams<T>): void => {
  plugin.beforeEach(node);

  const runner = original.bind(plugin);

  const handleRunner = (params: ProcessMdastRunnerParams<T>) => {
    const tracker = new RepairSourceTracker(params);

    try {
      runner({
        ...params,
        insertNext(content, replaceCurrent) {
          params.insertNext(content, replaceCurrent);

          tracker.recordInsertions(content);
        },
        recursive(nextNode) {
          tracker.runRecursive(nextNode, () => {
            runRepairPlugin<Parent>({ plugin, node: nextNode, safe, ...processOptions });
          });
        },
      });
    } finally {
      tracker.invalidate();
    }
  };

  try {
    processMdast({
      node,
      runner: handleRunner,
      ...options,
    });
  } catch (error) {
    if (!safe) {
      throw error;
    }

    console.error(`[Repair plugin error: ${getPluginName(plugin)}]`, error);
  }

  plugin.afterEach(node);
};

export const runRepairPlugin = <T extends Parent | RootContent>({
  plugin,
  node,
  safe = true,
  ...processOptions
}: RunRepairPluginParams<T>) => {
  const options = resolveTraverseOptions(processOptions, plugin.config);

  plugin.before(node);

  if (isFunction(plugin.runner)) {
    executeRunner({
      original: plugin.runner,
      plugin,
      node,
      safe,
      options,
      processOptions,
    });
  } else {
    for (const original of plugin.runner) {
      executeRunner({
        original,
        plugin,
        node,
        safe,
        options,
        processOptions,
      });
    }
  }

  plugin.after(node);
};

interface RepairPluginPass {
  /**
   * Repair plugins to execute.
   */
  plugins: IRepairPlugin[];

  /**
   * Enables plugins that only run in ending repair mode.
   * @default false
   */
  ending?: boolean;
}

export type ProcessRepairByPluginsParams<T extends Parent | RootContent = Root> = RepairPluginPass &
  OmitWithType<RunRepairPluginParams<T>, 'plugin'>;

export type RunOrderedRepairPluginsParams<T extends Parent | RootContent = Root> = OmitWithType<
  ProcessRepairByPluginsParams<T>,
  'ending'
>;

export const orderActiveRepairPlugins = (
  plugins: readonly IRepairPlugin[],
  ending = false,
): IRepairPlugin[] => {
  const active = plugins.filter((item) => {
    const { ending: endingOnly = false } = item.config;

    return !endingOnly || ending;
  });

  return sortBy(active, (plugin) => plugin.config.priority ?? PluginPriority.Default);
};

const releaseRepairPass = (cleanups: RepairPluginCleanup[]): void => {
  let hasError = false;
  let firstError: unknown;

  for (let index = cleanups.length - 1; index >= 0; index -= 1) {
    try {
      cleanups[index]?.();
    } catch (error) {
      if (!hasError) {
        hasError = true;

        firstError = error;
      }
    }
  }

  if (hasError) {
    throw firstError;
  }
};

export const runOrderedRepairPlugins = <T extends Parent | RootContent>({
  node,
  plugins,
  safe,
  ...processOptions
}: RunOrderedRepairPluginsParams<T>): void => {
  if (plugins.length === 0) {
    return;
  }

  let cleanups: RepairPluginCleanup[] | null = null;

  const leaveOpenPhrasing = enterOpenRepairPhrasingPass();

  try {
    for (const plugin of plugins) {
      const cleanup = plugin.prepare(node);

      if (cleanup) {
        (cleanups ??= []).push(cleanup);
      }
    }

    for (const plugin of plugins) {
      runRepairPlugin({
        plugin,
        node,
        safe,
        ...processOptions,
      });
    }
  } finally {
    try {
      if (cleanups) {
        releaseRepairPass(cleanups);
      }
    } finally {
      leaveOpenPhrasing();
    }
  }
};

export const processRepairByPlugins = <T extends Parent | RootContent>({
  node,
  plugins,
  ending = false,
  safe,
  ...processOptions
}: ProcessRepairByPluginsParams<T>) => {
  runOrderedRepairPlugins({
    node,
    plugins: orderActiveRepairPlugins(plugins, ending),
    safe,
    ...processOptions,
  });
};
