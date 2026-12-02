import { useStateValue } from '@fluxdown/react-hooks';
import { memo, useMemo } from 'react';
import { toState } from 'stative';

import type { BlockReconcilerProps } from './type';

import { useRender } from '../../context';
import { orderRenderPlugins, renderParentChildren } from './utils';

export const BlockReconciler = /*#__PURE__*/ memo(function BlockReconciler({
  block,
  patches,
  plugins,
}: BlockReconcilerProps) {
  const { getProps } = useRender();

  const root = useStateValue(block.value);

  const patchState = useMemo(() => toState(patches), [patches]);

  const pluginState = useMemo(() => toState(plugins), [plugins]);

  const renderPlugins = useStateValue(pluginState);

  const orderedPlugins = useMemo(() => orderRenderPlugins(renderPlugins), [renderPlugins]);

  return renderParentChildren({
    parent: root,
    parents: [root],
    patches: patchState,
    plugins: orderedPlugins,
    getProps,
  });
});
