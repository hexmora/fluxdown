import type { Element, Root as HastRoot } from 'hast';

import type { TextContent } from './text';

import { isHiddenTagName } from '../content';
import {
  getIgnoredTableWhitespaceIndexes,
  isTableColumnDefinition,
  isTableStructureTagName,
} from './content';

export type HastIndexCache = {
  lengths: WeakMap<Element, number>;
  whitespace: WeakMap<HastRoot | Element, ReadonlySet<number> | undefined>;
};

export const createHastIndexCache = (): HastIndexCache => ({
  lengths: new WeakMap(),
  whitespace: new WeakMap(),
});

export const tableWhitespace = (
  node: HastRoot | Element,
  tagName: string | undefined,
  cache?: HastIndexCache,
) => {
  if (cache?.whitespace.has(node)) {
    return cache.whitespace.get(node);
  }

  const ignored = getIgnoredTableWhitespaceIndexes(tagName, node.children);

  cache?.whitespace.set(node, ignored);
  return ignored;
};

type Frame = {
  node: HastRoot | Element;
  ignored: ReadonlySet<number> | undefined;
  index: number;
  start: number;
};

/** Counts visible content units using the same text and table rules as sliceHast. */
export const countHast = (root: HastRoot, text: TextContent, cache?: HastIndexCache): number => {
  if (root?.type !== 'root' || !Array.isArray(root.children)) {
    return 0;
  }

  const frames: Frame[] = [
    { node: root, ignored: tableWhitespace(root, undefined, cache), index: 0, start: 0 },
  ];
  let length = 0;

  while (frames.length > 0) {
    const frame = frames[frames.length - 1]!;

    if (frame.index >= frame.node.children.length) {
      if (frame.node.type === 'element') {
        cache?.lengths.set(frame.node, length - frame.start);
      }

      frames.pop();
      continue;
    }

    const index = frame.index++;
    const node = frame.node.children[index];

    if (node?.type === 'text') {
      if (!frame.ignored?.has(index)) {
        length += text.size(node);
      }

      continue;
    }

    if (node?.type !== 'element') {
      continue;
    }

    const known = cache?.lengths.get(node);

    if (known !== undefined) {
      length += known;
      continue;
    }

    const tagName = node.tagName.toLowerCase();

    if (isHiddenTagName(tagName) || isTableColumnDefinition(tagName)) {
      cache?.lengths.set(node, 0);
      continue;
    }

    if (!Array.isArray(node.children) || node.children.length === 0) {
      const width = isTableStructureTagName(tagName) ? 0 : 1;

      cache?.lengths.set(node, width);
      length += width;
      continue;
    }

    frames.push({ node, ignored: tableWhitespace(node, tagName, cache), index: 0, start: length });
  }

  return length;
};
