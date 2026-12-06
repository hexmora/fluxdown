import type { Parent, PhrasingContent } from 'mdast';

import { last, nth } from '@fluxdown/utils';

import { getRepairSourceOffset, isRepairMarker, sliceRepairText } from '../../../utils';

export const getInlineCodeValue = (
  node: Parent,
  index: number,
  offset: number,
  length: number,
  openTableCell = node.type === 'tableCell',
): string | undefined => {
  const child = node.children[index];

  if (child?.type !== 'text' || child.data?.source === undefined) {
    return undefined;
  }

  const sourceOffset = getRepairSourceOffset(child, offset, length);

  if (sourceOffset === undefined) {
    return undefined;
  }

  let value = child.data.source.slice(sourceOffset + length);

  let decoded = child.value.slice(offset + length);

  for (const following of node.children.slice(index + 1)) {
    if (following.data?.source === undefined) {
      return undefined;
    }

    value += following.data.source;

    decoded += 'value' in following ? following.value : '';
  }

  /*
   * Multiline containers include source prefixes absent from their literal values.
   */
  if (/[\r\n]/.test(value) && value !== decoded) {
    return undefined;
  }

  const source = node.data?.source;

  const tailSource = last(node.children)?.data?.source;

  const padding = source?.match(/[ \t]+$/)?.[0];

  if (
    source !== undefined &&
    tailSource !== undefined &&
    padding &&
    source.endsWith(tailSource + padding)
  ) {
    value += padding;
  }

  /*
   * In a verified open table cell at physical EOF (no trailing whitespace or closer),
   * an unpaired trailing backslash may still escape an incoming pipe delimiter.
   */
  if (
    openTableCell &&
    source !== undefined &&
    source.endsWith('\\') &&
    /(?:^|[^\\])(?:\\\\)*\\$/.test(value)
  ) {
    value = value.slice(0, -1);
  }

  const closing = value.match(/`+$/)?.[0];

  if (closing && closing.length < length) {
    value = value.slice(0, -closing.length);
  }

  value = value.replace(/\r\n?|\n/g, ' ');

  if (value.startsWith(' ') && value.endsWith(' ') && /[^ ]/.test(value)) {
    value = value.slice(1, -1);
  }

  /*
   * GFM tables unescape pipes in code, while preserving escaped backslashes.
   */
  return node.type === 'tableCell'
    ? value.replace(/\\([\\|])/g, (match, character: string) =>
        character === '|' ? character : match,
      )
    : value;
};

export const getIncompleteInlineCodeChildren = (
  node: Parent,
  openTableCell = node.type === 'tableCell',
): PhrasingContent[] | undefined => {
  const { children } = node;

  for (let childIndex = 0; childIndex < children.length; childIndex += 1) {
    const child = nth(children, childIndex);

    if (child?.type !== 'text') {
      continue;
    }

    for (let offset = 0; offset < child.value.length; offset += 1) {
      if (child.value.charAt(offset) !== '`') {
        continue;
      }

      let length = 1;

      while (child.value.charAt(offset + length) === '`') {
        length += 1;
      }

      if (!isRepairMarker(child, offset, length)) {
        offset += length - 1;

        continue;
      }

      const prefix = sliceRepairText(child, 0, offset);

      const value = getInlineCodeValue(node, childIndex, offset, length, openTableCell);

      if (!prefix || value === undefined) {
        return;
      }

      const replacement = children.slice(0, childIndex) as PhrasingContent[];

      if (prefix.value.length > 0) {
        replacement.push(prefix);
      }

      if (value.length > 0) {
        replacement.push({ type: 'inlineCode', value });
      }

      return replacement;
    }
  }
};
