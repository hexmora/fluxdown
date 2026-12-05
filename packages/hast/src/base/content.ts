import type { Element, Root, RootContent, Text } from 'hast';

import { cloneDeep } from '@fluxdown/utils';

// oxlint-disable-next-line unicorn/prefer-set-has -- Fixed lookup tables use arrays by convention.
const TABLE_STRUCTURE_TAG_NAMES = [
  'caption',
  'col',
  'colgroup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
];

// oxlint-disable-next-line unicorn/prefer-set-has -- Fixed lookup tables use arrays by convention.
const TABLE_LAYOUT_TAG_NAMES = ['colgroup', 'table', 'tbody', 'tfoot', 'thead', 'tr'];

const PRESERVED_WHITESPACE_DATA_KEY = 'fluxdownPreservedWhitespace';

const isWhitespaceWithLineBreak = (value: string) => {
  return value.trim().length === 0 && /[\r\n]/.test(value);
};

export const isTableStructureTagName = (tagName: string) => {
  return TABLE_STRUCTURE_TAG_NAMES.includes(tagName.toLowerCase());
};

export const isTableColumnDefinition = (tagName: string) => {
  return tagName.toLowerCase() === 'col';
};

export const isTableWhitespace = (node: Text) => {
  const data = node.data as Record<string, unknown> | undefined;

  return data?.[PRESERVED_WHITESPACE_DATA_KEY] !== true && isWhitespaceWithLineBreak(node.value);
};

export const getIgnoredTableWhitespaceIndexes = (
  parentTagName: string | undefined,
  children: readonly RootContent[],
) => {
  const layout = parentTagName !== undefined && TABLE_LAYOUT_TAG_NAMES.includes(parentTagName);

  if (!layout && children.length < 2) {
    return undefined;
  }

  let ignored: Set<number> | undefined;
  let pending: number[] | undefined;
  let followsTable = false;

  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];

    if (!child || child.type === 'comment' || child.type === 'doctype') {
      continue;
    }

    if (child.type === 'text') {
      if (child.value.length === 0) {
        continue;
      }

      if (isTableWhitespace(child)) {
        if (layout || followsTable) {
          (ignored ??= new Set()).add(index);
        } else {
          (pending ??= []).push(index);
        }

        continue;
      }
    }

    followsTable = child.type === 'element' && isTableStructureTagName(child.tagName);

    if (pending?.length) {
      if (followsTable) {
        ignored ??= new Set();

        for (const sibling of pending) {
          ignored.add(sibling);
        }
      }

      pending.length = 0;
    }
  }

  return ignored;
};

const copyMetadata = (node: Element | Root | Text) => {
  if (node.data !== undefined) {
    node.data = cloneDeep(node.data);
  }

  if (node.position !== undefined) {
    node.position = {
      ...node.position,
      start: { ...node.position.start },
      end: { ...node.position.end },
    };
  }
};

export const cloneParent = <T extends Element | Root>(node: T, children: T['children']): T => {
  const result = { ...node, children };

  copyMetadata(result);

  if (result.type === 'element') {
    const properties = { ...result.properties };

    for (const key in properties) {
      if (Object.hasOwn(properties, key)) {
        const value = properties[key];

        if (Array.isArray(value)) {
          properties[key] = value.slice();
        }
      }
    }

    result.properties = properties;
  }

  return result;
};

export const cloneTextFragment = (node: Text, value: string): Text => {
  const result = { ...node, value };

  copyMetadata(result);

  if (isWhitespaceWithLineBreak(value)) {
    result.data = { ...result.data, [PRESERVED_WHITESPACE_DATA_KEY]: true };
  }

  return result;
};
