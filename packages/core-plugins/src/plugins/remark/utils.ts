import type { Root } from 'mdast';
import type { Plugin } from 'unified';
import type { Node } from 'unist';

import { assign, isArray, isEmpty, isUndefined } from '@fluxdown/utils';

import {
  captureFenceIndentation,
  isCodeIndentedDisabled,
  retainFenceIndentation,
  type RetainFenceIndentationOptions,
} from '../../utils/repair/fence-indentation';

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
 * The literal a positionless phrasing node spans: autolink-literal post-processing splits text
 * into such text and link nodes without coordinates.
 */
const getLiteralText = (node: Node): string | undefined => {
  if (node.type === 'text') {
    return (node as Node & { value: string }).value;
  }

  const children = (node as Node & { children?: Node[] }).children;

  const child = node.type === 'link' && children?.length === 1 ? children[0] : undefined;

  return child?.type === 'text' ? (child as Node & { value: string }).value : undefined;
};

const withSource = <T extends Node>(node: T, sourceText: string): T => {
  return { ...node, data: buildNodeData(node.data, sourceText) };
};

/**
 * Recover provenance for runs of positionless paragraph children when the raw text between
 * their positioned neighbours is exactly their concatenated literals.
 */
const restoreRunSources = (node: Node, children: Node[], source: string): Node[] => {
  if (node.type !== 'paragraph' || children.every((child) => child.position)) {
    return children;
  }

  const result = [...children];

  for (let index = 0; index < result.length; index += 1) {
    if (result[index]!.position) {
      continue;
    }

    let end = index;

    while (end < result.length && !result[end]!.position) {
      end += 1;
    }

    const from =
      index === 0 ? node.position?.start.offset : result[index - 1]!.position?.end.offset;

    const to =
      end === result.length ? node.position?.end.offset : result[end]!.position?.start.offset;

    const literals = result.slice(index, end).map(getLiteralText);

    if (
      !isUndefined(from) &&
      !isUndefined(to) &&
      literals.every((literal) => !isUndefined(literal)) &&
      literals.join('') === source.slice(from, to)
    ) {
      let offset = from;

      for (let cursor = index; cursor < end; cursor += 1) {
        const sourceText = source.slice(offset, offset + literals[cursor - index]!.length);

        const child = withSource(result[cursor]!, sourceText);

        if ('children' in child && isArray(child.children)) {
          assign(child, {
            children: child.children.map((item: Node) => withSource(item, sourceText)),
          });
        }

        result[cursor] = child;

        offset += sourceText.length;
      }
    }

    index = end;
  }

  return result;
};

/**
 * Capture provenance before transformers run; repairs never consult coordinates.
 */
export const setTextSourceByNode = <T extends Node>(
  node: T,
  source: string,
  fenceOptions?: RetainFenceIndentationOptions,
): T => {
  const start = node.position?.start.offset;

  const end = node.position?.end.offset;

  const sourceText =
    !isUndefined(start) && !isUndefined(end) ? source.slice(start, end) : undefined;

  const data = buildNodeData(node.data, sourceText);

  const { data: _previousData, ...rest } = node;

  const result = (isUndefined(data) ? { ...rest } : { ...rest, data }) as T;

  if (result.type === 'code' && fenceOptions) {
    retainFenceIndentation(result, fenceOptions);
  }

  if ('children' in node && isArray(node.children)) {
    assign(result, {
      children: restoreRunSources(
        node,
        node.children.map((child: Node) => setTextSourceByNode(child, source, fenceOptions)),
        source,
      ),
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
    const data = this.data();

    captureFenceIndentation(data);

    this.parser = (source, file) => {
      const fenceOptions: RetainFenceIndentationOptions = {
        captureActive: true,
        arbitrary: isCodeIndentedDisabled(data),
      };

      return setTextSourceByNode(parser(source, file), source, fenceOptions);
    };
  }
};
