import type { Text } from 'hast';

import { getTextUnits } from '../content';
import { cloneTextFragment } from './content';

// ASCII code units are graphemes except when CRLF forms a single grapheme.
// oxlint-disable-next-line no-control-regex -- ASCII includes C0 controls.
const NON_LINEAR_GRAPHEMES = /[^\x00-\x7f]|\r\n/;

export type TextSelection = {
  node: Text | null;
  length: number;
  selected: number;
  complete: boolean;
};

export type TextContent = {
  size(node: Text): number;
  copy(node: Text): Text;
  slice(node: Text, start: number, end: number): TextSelection;
};

const copy = (node: Text) => cloneTextFragment(node, node.value);

const select = (
  node: Text,
  from: number,
  to: number,
  selected: number,
  length: number,
  complete: boolean,
) => ({
  node: selected > 0 ? cloneTextFragment(node, node.value.slice(from, to)) : null,
  length,
  selected,
  complete,
});

const selectLinear = (node: Text, start: number, end: number, complete = true) => {
  const length = complete ? node.value.length : end;
  const from = Math.min(Math.max(0, start), length);
  const to = Math.min(end, length);

  return select(node, from, to, to - from, length, complete);
};

// Bound the part that needs Intl segmentation. Both cuts are between two
// ASCII units, with one ASCII unit of context left beside non-ASCII text.
const linearEdges = (value: string, first: number) => {
  const start = Math.max(0, first - 1);
  let end = value.length;

  while (end > first + 1) {
    const code = value.charCodeAt(end - 1);

    if (code > 127 || code === 13) {
      break;
    }

    end -= 1;
  }

  return { start, end: Math.min(end + 1, value.length) };
};

export const textContent: TextContent = {
  size(node) {
    const first = node.value.search(NON_LINEAR_GRAPHEMES);

    if (first === -1) {
      return node.value.length;
    }

    const middle = linearEdges(node.value, first);
    let length = middle.start + node.value.length - middle.end;

    for (const _unit of getTextUnits(node.value.slice(middle.start, middle.end))) {
      length += 1;
    }

    return length;
  },
  copy,
  slice(node, start, end) {
    // Read one code unit past the cut. An ASCII unit there rules out a
    // combining mark, surrogate pair, or CRLF crossing the cut.
    const through = end < node.value.length ? node.value.slice(0, end + 1) : node.value;

    const first = through.search(NON_LINEAR_GRAPHEMES);

    if (first === -1) {
      return selectLinear(node, start, end, through.length === node.value.length);
    }

    const from = Math.max(0, start);
    const middle = linearEdges(node.value, first);
    let length = middle.start;
    let fromOffset = Math.min(from, middle.start);
    let toOffset = middle.start;

    for (const unit of getTextUnits(node.value.slice(middle.start, middle.end))) {
      toOffset += unit.length;
      length += 1;

      if (length <= from) {
        fromOffset = toOffset;
      }

      if (length >= end) {
        break;
      }
    }

    if (toOffset === middle.end && length < end) {
      if (from > length) {
        fromOffset = Math.min(node.value.length, middle.end + from - length);
      }

      const trailing = Math.min(end - length, node.value.length - middle.end);
      toOffset += trailing;
      length += trailing;
    }

    return select(
      node,
      fromOffset,
      toOffset,
      Math.max(0, length - from),
      length,
      toOffset === node.value.length,
    );
  },
};

type GraphemeIndex = {
  boundaries: number[];
  remaining: Iterator<string> | null;
};

type TextEntry = {
  // Undefined until first read, null when code units are grapheme boundaries.
  index?: GraphemeIndex | null;
  offset?: number;
  length?: number;
};

const indexThrough = (index: GraphemeIndex, end: number) => {
  const { boundaries } = index;

  while (index.remaining && boundaries.length <= end) {
    const next = index.remaining.next();

    if (next.done) {
      index.remaining = null;
    } else {
      boundaries.push(boundaries[boundaries.length - 1]! + next.value.length);
    }
  }

  return boundaries.length - 1;
};

/** Fragments retain views into the revision's incrementally indexed graphemes. */
export class IndexedTextContent implements TextContent {
  private readonly entries = new WeakMap<Text, TextEntry>();

  private entryOf(node: Text) {
    let entry = this.entries.get(node);

    if (!entry) {
      entry = {};
      this.entries.set(node, entry);
    }

    return entry;
  }

  private indexOf(node: Text, entry: TextEntry) {
    if (entry.index === undefined) {
      entry.index = NON_LINEAR_GRAPHEMES.test(node.value)
        ? { boundaries: [0], remaining: getTextUnits(node.value) }
        : null;
    }

    return entry.index;
  }

  size(node: Text) {
    const entry = this.entryOf(node);

    if (entry.length !== undefined) {
      return entry.length;
    }

    const index = this.indexOf(node, entry);

    return index ? indexThrough(index, Infinity) : node.value.length;
  }

  copy(node: Text) {
    const result = copy(node);

    this.entries.set(result, this.entryOf(node));

    return result;
  }

  slice(node: Text, start: number, end: number): TextSelection {
    const entry = this.entryOf(node);
    const index = this.indexOf(node, entry);

    if (!index) {
      return selectLinear(node, start, end);
    }

    const offset = entry.offset ?? 0;
    const length = entry.length ?? indexThrough(index, offset + end);
    const complete = entry.length !== undefined || index.remaining === null;
    const from = Math.min(Math.max(0, start), length);
    const to = Math.min(end, length);

    if (from === to) {
      return { node: null, length, selected: 0, complete };
    }

    const { boundaries } = index;
    const origin = boundaries[offset]!;
    const selected = to - from;
    const result = cloneTextFragment(
      node,
      node.value.slice(boundaries[offset + from]! - origin, boundaries[offset + to]! - origin),
    );

    this.entries.set(result, { index, offset: offset + from, length: selected });

    return { node: result, length, selected, complete };
  }
}
