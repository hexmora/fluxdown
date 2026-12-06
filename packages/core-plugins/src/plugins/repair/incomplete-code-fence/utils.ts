import type { Code, Parent, RootContent } from 'mdast';

import { getFenceTailIndentation } from '../../../utils/repair/fence-indentation';

const expandTabs = (line: string): string => {
  let result = '';

  for (const character of line) {
    result += character === '\t' ? ' '.repeat(4 - (result.length % 4)) : character;
  }

  return result;
};

const isAllowedContainerGap = (parent: Parent, gap: string, first: boolean, quoteDepth: number) => {
  if (parent.type === 'blockquote') {
    return /^[\s>]*$/.test(gap);
  }

  if (parent.type === 'listItem' && first) {
    return /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+$/.test(gap);
  }

  return quoteDepth > 0 ? /^[\s>]*$/.test(gap) : /^\s*$/.test(gap);
};

const getSourceStartLine = (node: Parent, parents: Parent[]): string | undefined => {
  let child: Parent | RootContent = node;
  let offset = 0;
  let source = child.data?.source;

  for (let parentIndex = 0; parentIndex < parents.length; parentIndex += 1) {
    const parent = parents[parentIndex]!;
    const raw = parent.data?.source;

    if (source === undefined || raw === undefined) {
      return;
    }

    const quoteDepth = parents
      .slice(parentIndex)
      .filter((ancestor) => ancestor.type === 'blockquote').length;

    let cursor = 0;
    let start = -1;

    for (const sibling of parent.children) {
      const siblingSource = sibling.data?.source;

      if (siblingSource === undefined) {
        return;
      }

      start = raw.indexOf(siblingSource, cursor);

      if (
        start < 0 ||
        !isAllowedContainerGap(parent, raw.slice(cursor, start), cursor === 0, quoteDepth)
      ) {
        return;
      }

      if (sibling === child) {
        break;
      }

      cursor = start + siblingSource.length;
      start = -1;
    }

    if (start < 0) {
      return;
    }

    offset += start;
    source = raw;
    child = parent;
  }

  if (source === undefined) {
    return;
  }

  const lineStart =
    Math.max(source.lastIndexOf('\n', offset - 1), source.lastIndexOf('\r', offset - 1)) + 1;
  const lineEnd = source.slice(offset).search(/[\r\n]/);

  return expandTabs(source.slice(lineStart, lineEnd < 0 ? undefined : offset + lineEnd));
};

type Container = { type: 'quote' } | { type: 'list'; width: number };

const stripContainers = (
  line: string,
  containers: Container[],
  initial = false,
): string | undefined => {
  let value = line;

  for (const container of containers) {
    if (container.type === 'quote') {
      const prefix = /^ {0,3}> ?/.exec(value);

      if (!prefix) {
        return;
      }

      value = value.slice(prefix[0].length);
    } else {
      const marker = initial ? /^ {0,3}(?:[-+*]|\d{1,9}[.)]) +/.exec(value) : undefined;

      if (!value.startsWith(' '.repeat(container.width)) && !marker) {
        return;
      }

      value = value.slice(container.width);
    }
  }

  return value;
};

const getFenceTailLine = (source: string, parents: Parent[]): string | undefined => {
  const containers: Container[] = [];

  for (let index = parents.length - 1; index >= 0; index -= 1) {
    const parent = parents[index]!;

    if (parent.type === 'blockquote') {
      containers.push({ type: 'quote' });
    } else if (parent.type === 'listItem') {
      const firstLine = getSourceStartLine(parent, parents.slice(index + 1));
      const line =
        firstLine === undefined ? undefined : stripContainers(firstLine, containers, true);
      const marker =
        line === undefined ? undefined : /^( {0,3})([-+*]|\d{1,9}[.)])( +|$)/.exec(line);

      if (!marker) {
        return;
      }

      const padding = marker[3]!.length;
      const width =
        marker[1]!.length +
        marker[2]!.length +
        (padding >= 1 && padding <= 4 && line!.slice(marker[0].length) !== '' ? padding : 1);

      containers.push({ type: 'list', width });
    }
  }

  const lastLine = source.slice(Math.max(source.lastIndexOf('\n'), source.lastIndexOf('\r')) + 1);

  return stripContainers(expandTabs(lastLine), containers);
};

export interface IncompleteFenceOptions {
  /**
   * Whether CommonMark's 4-column indented code limit is active.
   * When `false`, Micromark accepts fences and closers at any indentation.
   * @default true
   */
  indentedCode?: boolean;
}

export const getIncompleteFenceValue = (
  node: Code,
  parents: Parent[] = [],
  options: IncompleteFenceOptions = {},
): string | undefined => {
  const source = node.data?.source;

  if (source === undefined) {
    return undefined;
  }

  const captured = getFenceTailIndentation(node);

  const arbitrary = captured?.kind === 'arbitrary' || options.indentedCode === false;

  const opener = (arbitrary ? /^[ \t]*(`{3,}|~{3,})/ : /^ {0,3}(`{3,}|~{3,})/).exec(source)?.[1];

  const tail = (
    arbitrary ? /(?:^|\r\n|\r|\n)([ \t]*)(`+|~+)$/ : /(?:^|\r\n|\r|\n)( {0,3})(`+|~+)$/
  ).exec(node.value);

  const marker = tail?.[2];

  if (
    !opener ||
    !tail ||
    !marker ||
    marker.charAt(0) !== opener.charAt(0) ||
    marker.length >= opener.length ||
    /(`+|~+)$/.exec(source)?.[0] !== marker
  ) {
    return undefined;
  }

  if (!arbitrary) {
    if (captured?.kind === 'measured') {
      // Single authoritative check using Micromark's exact stripped prefix width.
      if (tail[1]!.length + captured.width > 3) {
        return undefined;
      }
    } else {
      // Capture missing (e.g. cloned AST or standalone repairMarkdown): never assume zero.
      // Validate the physical container-relative tail line purely from source provenance.
      const line = getFenceTailLine(source, parents);

      if (line === undefined || !/^ {0,3}(`+|~+)$/.test(line) || line.trimStart() !== marker) {
        return undefined;
      }
    }
  }

  return node.value.slice(0, tail.index);
};
