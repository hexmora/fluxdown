import type { IReactRenderPlugin } from '@fluxdown/react-base-plugins/base';
import type { Element, ElementContent, Parent, RootContent } from 'hast';
import type { ReactNode } from 'react';

import { isHastElement, isHastParent } from '@fluxdown/react-base-plugins/base';
import { PluginPriority } from '@fluxdown/types';
import { isObject, isString, reverse, sortBy } from '@fluxdown/utils';
import { Fragment } from 'react';

import type { RenderNodeParams, RenderParentChildrenParams } from './type';

const isElementContent = (node: RootContent): node is ElementContent =>
  node.type === 'comment' || node.type === 'element' || node.type === 'text';

const getChildKey = (node: RootContent, fallbackIndex: number) => {
  if (
    node.type === 'element' &&
    node.properties?.dataParserPatch === '1' &&
    isString(node.properties.dataPatchKey)
  ) {
    return `patch:${node.properties.dataPatchKey}`;
  }

  if (isString(node.data?.renderKey)) {
    return `render:${node.data.renderKey}`;
  }

  const tagName = node.type === 'element' ? `:${node.tagName}` : '';

  return `${fallbackIndex}:${node.type}${tagName}`;
};

export const orderRenderPlugins = (plugins: IReactRenderPlugin[]): IReactRenderPlugin[] => {
  return sortBy(reverse(plugins), (plugin) => plugin.config.priority ?? PluginPriority.Default);
};

export const renderParentChildren = ({
  parent,
  parents,
  patches,
  plugins,
  getProps,
}: RenderParentChildrenParams): ReactNode[] =>
  parent.children.map((child, index) => {
    if (!isElementContent(child)) {
      return null;
    }

    const node = renderNode({ node: child, parents, patches, plugins, getProps });

    if (isObject(node)) {
      return <Fragment key={getChildKey(child, index)}>{node}</Fragment>;
    }

    return node;
  });

const renderNode = ({
  node,
  parents,
  patches,
  plugins,
  getProps: getNodeProps,
}: RenderNodeParams): ReactNode => {
  const matched = plugins.find((plugin) => plugin.match({ node, parents }));

  if (!matched) {
    return null;
  }

  const childParents = isHastParent(node) ? [...parents, node] : parents;

  const render = (child: ElementContent) =>
    renderNode({ node: child, parents: childParents, patches, plugins, getProps: getNodeProps });

  const renderChildren = (target?: Parent) => {
    const parent = target ?? (isHastParent(node) ? node : null);

    if (!parent) {
      return null;
    }

    const nextParents = parent === node ? childParents : [...childParents, parent];

    return renderParentChildren({
      parent,
      parents: nextParents,
      patches,
      plugins,
      getProps: getNodeProps,
    });
  };

  const getProps = (target?: Element) => {
    if (getNodeProps === null) {
      return {};
    }

    const current = target ?? (isHastElement(node) ? node : undefined);

    return getNodeProps ? getNodeProps(current) : { ...current?.properties };
  };

  return matched.render({
    getProps,
    node,
    parents,
    patches,
    render,
    renderChildren,
  });
};
