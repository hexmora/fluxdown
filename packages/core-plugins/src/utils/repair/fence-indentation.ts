import type { Code } from 'mdast';
import type { Options as FromMarkdownOptions, Handle } from 'mdast-util-from-markdown';
import type { Extension as MicromarkExtension } from 'micromark-util-types';
import type { Data } from 'unified';
import type { Node, Position } from 'unist';

interface FenceIndentationRecord {
  line: number;
  width: number;
}

/**
 * Three-state fence tail indentation captured from Micromark:
 * - `arbitrary`: `codeIndented` was disabled in Micromark, so any indentation can close a fence.
 * - `measured`: `codeIndented` was enabled and the hook observed this code node (`width` is 0..3).
 * - `undefined` (not present in the map): capture is missing (e.g. cloned AST or no parser hook),
 *   so callers must fall back to pure source-provenance validation and never assume zero.
 */
export type FenceTailIndentation = { kind: 'arbitrary' } | { kind: 'measured'; width: number };

const strippedPrefixes = new WeakMap<Position, FenceIndentationRecord>();

const tailIndentation = new WeakMap<Node, FenceTailIndentation>();

const installedData = new WeakSet<object>();

const recordFenceIndentation: Handle = function (token) {
  if (this.tokenStack.at(-1)?.[0].type !== 'codeFenced') {
    return;
  }

  // The fragment above the code node is the parser's buffer for the code value.
  const code = this.stack.at(-2);

  if (code?.type === 'code' && code.position) {
    strippedPrefixes.set(code.position, {
      line: token.start.line,
      width: this.sliceSerialize(token, true).length,
    });
  }
};

export type FenceRemarkData = Data & {
  micromarkExtensions?: MicromarkExtension[];
  fromMarkdownExtensions?: FromMarkdownOptions['mdastExtensions'];
};

export const isCodeIndentedDisabled = (data: FenceRemarkData): boolean => {
  return Boolean(
    data.micromarkExtensions?.some(({ disable }) => disable?.null?.includes('codeIndented')),
  );
};

export const captureFenceIndentation = (data: FenceRemarkData): void => {
  if (installedData.has(data)) {
    return;
  }

  installedData.add(data);

  const extensions = data.fromMarkdownExtensions ?? [];

  const previous = extensions
    .flat()
    .reduce<Handle | undefined>(
      (handler, extension) => extension.exit?.linePrefix ?? handler,
      undefined,
    );

  data.fromMarkdownExtensions = [
    ...extensions,
    {
      exit: {
        linePrefix(token) {
          recordFenceIndentation.call(this, token);
          previous?.call(this, token);
        },
      },
    },
  ];
};

export interface RetainFenceIndentationOptions {
  /**
   * Whether the parse ran with `captureFenceIndentation` installed.
   */
  captureActive?: boolean;

  /**
   * Whether Micromark had `codeIndented` disabled during this parse.
   */
  arbitrary?: boolean;
}

export const retainFenceIndentation = (
  node: Node,
  options: RetainFenceIndentationOptions = {},
): void => {
  const { captureActive = false, arbitrary = false } = options;

  if (arbitrary) {
    tailIndentation.set(node, { kind: 'arbitrary' });

    return;
  }

  if (!captureActive) {
    return;
  }

  const position = node.position;

  if (!position) {
    return;
  }

  const prefix = strippedPrefixes.get(position);

  tailIndentation.set(node, {
    kind: 'measured',
    width: prefix && prefix.line === position.end.line ? prefix.width : 0,
  });
};

export const getFenceTailIndentation = (node: Code): FenceTailIndentation | undefined => {
  return tailIndentation.get(node);
};
