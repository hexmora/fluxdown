import type { Root } from 'mdast';
import type { Plugin } from 'unified';
import type { Node } from 'unist';

import { assign, isArray, isEmpty, isUndefined } from '@fluxdown/utils';

const buildNodeData = (
  nodeData: Node['data'],
  sourceText: string | undefined,
): Node['data'] | undefined => {
  if (!nodeData) {
    return isUndefined(sourceText) ? undefined : { source: sourceText };
  }

  const { source: _previous, ...rest } = nodeData;

  if (!isUndefined(sourceText)) {
    return { ...rest, source: sourceText };
  }

  return isEmpty(rest) ? undefined : rest;
};

/**
 * Capture provenance before transformers run; repairs never consult coordinates.
 */
export const setTextSourceByNode = <T extends Node>(node: T, source: string): T => {
  const start = node.position?.start.offset;

  const end = node.position?.end.offset;

  const sourceText =
    !isUndefined(start) && !isUndefined(end) ? source.slice(start, end) : undefined;

  const data = buildNodeData(node.data, sourceText);

  const { data: _previousData, ...rest } = node;

  const result = (isUndefined(data) ? { ...rest } : { ...rest, data }) as T;

  if ('children' in node && isArray(node.children)) {
    assign(result, {
      children: node.children.map((child: Node) => setTextSourceByNode(child, source)),
    });
  }

  return result;
};

/**
 * Shared attacher: unified installs this once before any tree transformer executes.
 */
export const setTextSource: Plugin<[], Root, Root> = function () {
  const parser = this.parser;

  if (parser) {
    this.parser = (source, file) => setTextSourceByNode(parser(source, file), source);
  }
};
