import type { Element, ElementContent, Root as HastRoot, RootContent } from 'hast';

import { ceil, floor, isArray, isNaN, max } from '@fluxdown/utils';

import type { HastIndexCache } from './size';
import type { TextContent } from './text';

import { isHiddenTagName } from '../content';
import { cloneParent, isTableColumnDefinition, isTableStructureTagName } from './content';
import { tableWhitespace } from './size';

type SliceFrame = {
  node: HastRoot | Element;
  children: readonly RootContent[];
  childIndex: number;
  output: ElementContent[];
  ignoredTableWhitespace: ReadonlySet<number> | undefined;
  tableDepth: number;
  hasSelection: boolean;
  start: number;
  complete: boolean;
};

const normalizeIndex = (index: number) => {
  return index < 0 ? ceil(index) : floor(index);
};

/**
 * Copies a half-open visible range while retaining its ancestor paths. Table
 * structure is kept as zero-width context so sliced cells stay aligned.
 */
export const copyHastRange = (
  root: HastRoot,
  startIndex: number,
  endIndex: number,
  text: TextContent,
  cache?: HastIndexCache,
): { root: HastRoot; length: number | undefined } | null => {
  if (
    !root ||
    typeof root !== 'object' ||
    root.type !== 'root' ||
    !isArray(root.children) ||
    isNaN(startIndex) ||
    isNaN(endIndex)
  ) {
    return null;
  }

  const start = max([0, normalizeIndex(startIndex)]) ?? 0;
  const end = normalizeIndex(endIndex);

  if (start === Infinity || end <= start) {
    return null;
  }

  const frames: SliceFrame[] = [
    {
      node: root,
      children: root.children,
      childIndex: 0,
      output: [],
      ignoredTableWhitespace: tableWhitespace(root, undefined, cache),
      tableDepth: 0,
      hasSelection: false,
      start: 0,
      complete: true,
    },
  ];
  let cursor = 0;
  let length: number | undefined = 0;

  while (frames.length > 0) {
    const frame = frames[frames.length - 1];

    if (!frame) {
      break;
    }

    if (cursor >= end && frame.tableDepth === 0 && frame.childIndex < frame.children.length) {
      frame.complete = false;
      frame.childIndex = frame.children.length;
    }

    if (frame.childIndex >= frame.children.length) {
      frames.pop();

      if (frame.node.type === 'root') {
        if (frame.hasSelection) {
          return { root: cloneParent(frame.node, frame.output), length };
        }

        continue;
      }

      const parentFrame = frames[frames.length - 1];

      if (frame.complete) {
        cache?.lengths.set(frame.node, cursor - frame.start);
      } else if (parentFrame) {
        parentFrame.complete = false;
      }

      const belongsToRetainedTable =
        parentFrame !== undefined &&
        frame.tableDepth > 0 &&
        parentFrame.tableDepth === frame.tableDepth &&
        isTableStructureTagName(frame.node.tagName);

      if (parentFrame && (frame.hasSelection || belongsToRetainedTable)) {
        parentFrame.output.push(cloneParent(frame.node, frame.output));

        if (frame.hasSelection) {
          parentFrame.hasSelection = true;
        }
      }

      continue;
    }

    const childIndex = frame.childIndex;
    const node = frame.children[childIndex];
    frame.childIndex += 1;

    if (!node) {
      continue;
    }

    if (node.type === 'text') {
      if (cursor >= end) {
        frame.complete = false;
        continue;
      }

      if (frame.ignoredTableWhitespace?.has(childIndex)) {
        continue;
      }

      if (start <= cursor && end === Infinity) {
        if (node.value.length > 0) {
          frame.output.push(text.copy(node));
          length = undefined;
          frame.complete = false;

          frame.hasSelection = true;
        }

        continue;
      }

      const selection = text.slice(node, start - cursor, end - cursor);

      cursor += selection.length;
      frame.complete &&= selection.complete;

      if (selection.node) {
        frame.output.push(selection.node);

        if (length !== undefined) {
          length += selection.selected;
        }

        frame.hasSelection = true;
      }

      continue;
    }

    if (node.type !== 'element') {
      continue;
    }

    const tagName = node.tagName.toLowerCase();

    if (isHiddenTagName(tagName)) {
      continue;
    }

    if (isTableColumnDefinition(tagName)) {
      if (frame.tableDepth > 0) {
        frame.output.push(cloneParent(node, []));
      }

      continue;
    }

    if (!Array.isArray(node.children) || node.children.length === 0) {
      if (isTableStructureTagName(tagName)) {
        if (frame.tableDepth > 0 && tagName !== 'table') {
          frame.output.push(cloneParent(node, []));
        }

        continue;
      }

      if (cursor >= end) {
        frame.complete = false;
        continue;
      }

      const nodeStart = cursor;
      cursor += 1;

      if (nodeStart >= start && nodeStart < end) {
        frame.output.push(cloneParent(node, []));
        frame.hasSelection = true;

        if (length !== undefined) {
          length += 1;
        }
      }

      continue;
    }

    const needsTableContext =
      frame.tableDepth > 0 && tagName !== 'table' && isTableStructureTagName(tagName);

    if (cursor >= end && !needsTableContext) {
      frame.complete = false;
      continue;
    }

    const known = cache?.lengths.get(node);

    if (known !== undefined && (known === 0 || cursor + known <= start) && !needsTableContext) {
      cursor += known;
      continue;
    }

    frames.push({
      node,
      children: node.children,
      childIndex: 0,
      output: [],
      ignoredTableWhitespace: tableWhitespace(node, tagName, cache),
      tableDepth: frame.tableDepth + (tagName === 'table' ? 1 : 0),
      hasSelection: false,
      start: cursor,
      complete: true,
    });
  }

  return null;
};
