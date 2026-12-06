import type { BoxProps } from 'ink';

import type {
  BorderGlyphSet,
  StyledGrapheme,
  StyledRun,
  TerminalCellStyle,
  WrapMode,
} from './type.ts';

import { ANSI_COLORS, BORDER_GLYPHS } from './consts.ts';

const EMOJI_PRESENTATION_RE = /\p{Emoji_Presentation}/u;

const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;

const REGIONAL_INDICATOR_PAIR_RE = /\p{Regional_Indicator}\p{Regional_Indicator}/u;

const ZERO_WIDTH_CLUSTER_RE = /^[\p{Mn}\p{Me}\p{Cf}\p{Cc}]+$/u;

const TAB_SPACES = 2;

export const resolveColor = (value: string | undefined): string | undefined => {
  if (!value || value === 'transparent') {
    return undefined;
  }

  return Object.hasOwn(ANSI_COLORS, value) ? ANSI_COLORS[value] : value;
};

export const resolveBorderGlyphs = (style: BoxProps['borderStyle']): BorderGlyphSet | undefined => {
  if (!style) {
    return undefined;
  }

  if (typeof style === 'string') {
    return Object.hasOwn(BORDER_GLYPHS, style) ? BORDER_GLYPHS[style] : BORDER_GLYPHS.single;
  }

  if (typeof style === 'object') {
    return style as BorderGlyphSet;
  }

  return undefined;
};

export const createGraphemeSegmenter = (): Intl.Segmenter | null => {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  }

  return null;
};

const isFullwidthCodePoint = (code: number): boolean => {
  if (code < 0x1100) {
    return false;
  }

  return (
    code <= 0x115f ||
    code === 0x2329 ||
    code === 0x232a ||
    (code >= 0x2e80 && code <= 0x303e) ||
    (code >= 0x3040 && code <= 0x3247) ||
    (code >= 0x3250 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0xa4c6) ||
    (code >= 0xa960 && code <= 0xa97c) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6b) ||
    (code >= 0xff01 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1b000 && code <= 0x1b122) ||
    code === 0x1b132 ||
    (code >= 0x1b150 && code <= 0x1b155) ||
    (code >= 0x1b164 && code <= 0x1b167) ||
    (code >= 0x1f200 && code <= 0x1f251) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
};

export const getGraphemeWidth = (grapheme: string): 0 | 1 | 2 => {
  if (grapheme.length === 0 || ZERO_WIDTH_CLUSTER_RE.test(grapheme)) {
    return 0;
  }

  const hasTextSelector = grapheme.includes('\uFE0E');

  const hasEmojiSelector = grapheme.includes('\uFE0F') || grapheme.includes('\u200D');

  if (REGIONAL_INDICATOR_PAIR_RE.test(grapheme)) {
    return 2;
  }

  if (!hasTextSelector && EMOJI_PRESENTATION_RE.test(grapheme)) {
    return 2;
  }

  if (hasEmojiSelector && EXTENDED_PICTOGRAPHIC_RE.test(grapheme)) {
    return 2;
  }

  const firstCodePoint = grapheme.codePointAt(0);

  if (firstCodePoint !== undefined && isFullwidthCodePoint(firstCodePoint)) {
    return 2;
  }

  return 1;
};

export const segmentGraphemes = (text: string, segmenter: Intl.Segmenter | null): string[] => {
  if (segmenter) {
    const result: string[] = [];

    for (const part of segmenter.segment(text)) {
      result.push(part.segment);
    }

    return result;
  }

  return Array.from(text);
};

export const needsFixedCellSpan = (char: string, width: 1 | 2): boolean => {
  if (width === 2) {
    return true;
  }

  if (char.length !== 1) {
    return true;
  }

  const code = char.charCodeAt(0);

  if (code >= 0x20 && code <= 0x7e) {
    return false;
  }

  // Box-drawing characters occupy one monospace column natively and stay seam-free when joined.
  if (code >= 0x2500 && code <= 0x257f) {
    return false;
  }

  return true;
};

export const isCellStyleEqual = (left: TerminalCellStyle, right: TerminalCellStyle): boolean => {
  return (
    left.fg === right.fg &&
    left.bg === right.bg &&
    left.bold === right.bold &&
    left.italic === right.italic &&
    left.underline === right.underline &&
    left.strikethrough === right.strikethrough &&
    left.dim === right.dim &&
    left.inverse === right.inverse
  );
};

export const hasVisibleCellStyle = (style: TerminalCellStyle): boolean => {
  return Boolean(style.bg || style.underline || style.strikethrough || style.inverse);
};

export const measureGraphemeLine = (line: StyledGrapheme[]): number => {
  let width = 0;

  for (const grapheme of line) {
    width += grapheme.width;
  }

  return width;
};

export const runsToHardLines = (
  runs: StyledRun[],
  segmenter: Intl.Segmenter | null,
): StyledGrapheme[][] => {
  const lines: StyledGrapheme[][] = [[]];

  for (const run of runs) {
    if (run.text.length === 0) {
      continue;
    }

    const parts = run.text.replaceAll('\r', '').split('\n');

    for (let partIndex = 0; partIndex < parts.length; partIndex += 1) {
      if (partIndex > 0) {
        lines.push([]);
      }

      const currentLine = lines[lines.length - 1];

      const part = parts[partIndex];

      if (!part) {
        continue;
      }

      for (const grapheme of segmentGraphemes(part, segmenter)) {
        if (grapheme === '\t') {
          for (let space = 0; space < TAB_SPACES; space += 1) {
            currentLine.push({ char: ' ', width: 1, style: run.style });
          }

          continue;
        }

        const width = getGraphemeWidth(grapheme);

        if (width === 1 || width === 2) {
          currentLine.push({ char: grapheme, width, style: run.style });
        }
      }
    }
  }

  return lines;
};

const truncateGraphemeLine = (
  line: StyledGrapheme[],
  maxWidth: number,
  mode: 'start' | 'middle' | 'end',
): StyledGrapheme[] => {
  if (maxWidth <= 0) {
    return [];
  }

  if (measureGraphemeLine(line) <= maxWidth) {
    return line;
  }

  const ellipsisStyle = line[line.length - 1]?.style ?? line[0]?.style ?? {};

  const ellipsis: StyledGrapheme = { char: '…', width: 1, style: ellipsisStyle };

  if (maxWidth === 1) {
    return [ellipsis];
  }

  if (mode === 'start') {
    const tail: StyledGrapheme[] = [];

    let width = 0;

    for (let index = line.length - 1; index >= 0; index -= 1) {
      const item = line[index];

      if (width + item.width > maxWidth - 1) {
        break;
      }

      tail.unshift(item);

      width += item.width;
    }

    return [ellipsis, ...tail];
  }

  if (mode === 'middle') {
    const leftBudget = Math.floor((maxWidth - 1) / 2);

    const rightBudget = maxWidth - 1 - leftBudget;

    const head: StyledGrapheme[] = [];

    let headWidth = 0;

    for (const item of line) {
      if (headWidth + item.width > leftBudget) {
        break;
      }

      head.push(item);

      headWidth += item.width;
    }

    const tail: StyledGrapheme[] = [];

    let tailWidth = 0;

    for (let index = line.length - 1; index >= 0; index -= 1) {
      const item = line[index];

      if (tailWidth + item.width > rightBudget) {
        break;
      }

      tail.unshift(item);

      tailWidth += item.width;
    }

    return [...head, ellipsis, ...tail];
  }

  const head: StyledGrapheme[] = [];

  let width = 0;

  for (const item of line) {
    if (width + item.width > maxWidth - 1) {
      break;
    }

    head.push(item);

    width += item.width;
  }

  return [...head, ellipsis];
};

interface WrapSegment {
  kind: 'space' | 'word' | 'wide';

  items: StyledGrapheme[];

  width: number;
}

const tokenizeForWrap = (line: StyledGrapheme[]): WrapSegment[] => {
  const segments: WrapSegment[] = [];

  let currentWord: StyledGrapheme[] = [];

  let currentWordWidth = 0;

  const flushWord = () => {
    if (currentWord.length === 0) {
      return;
    }

    segments.push({ kind: 'word', items: currentWord, width: currentWordWidth });

    currentWord = [];

    currentWordWidth = 0;
  };

  for (const item of line) {
    if (item.char === ' ') {
      flushWord();

      segments.push({ kind: 'space', items: [item], width: 1 });

      continue;
    }

    if (item.width === 2) {
      flushWord();

      segments.push({ kind: 'wide', items: [item], width: 2 });

      continue;
    }

    currentWord.push(item);

    currentWordWidth += item.width;
  }

  flushWord();

  return segments;
};

const wrapSingleLine = (line: StyledGrapheme[], maxWidth: number): StyledGrapheme[][] => {
  if (line.length === 0 || maxWidth <= 0) {
    return [line];
  }

  if (measureGraphemeLine(line) <= maxWidth) {
    return [line];
  }

  const output: StyledGrapheme[][] = [];

  let current: StyledGrapheme[] = [];

  let currentWidth = 0;

  let wrappedLine = false;

  const commitLine = () => {
    output.push(current);

    current = [];

    currentWidth = 0;

    wrappedLine = true;
  };

  const appendHardBroken = (items: StyledGrapheme[]) => {
    for (const item of items) {
      if (currentWidth > 0 && currentWidth + item.width > maxWidth) {
        commitLine();
      }

      current.push(item);

      currentWidth += item.width;
    }
  };

  for (const segment of tokenizeForWrap(line)) {
    if (segment.kind === 'space') {
      if (currentWidth === 0 && wrappedLine) {
        wrappedLine = false;

        continue;
      }

      if (currentWidth + 1 <= maxWidth) {
        current.push(segment.items[0]);

        currentWidth += 1;
      } else {
        commitLine();

        wrappedLine = false;
      }

      continue;
    }

    if (currentWidth + segment.width <= maxWidth) {
      current.push(...segment.items);

      currentWidth += segment.width;

      continue;
    }

    if (segment.width <= maxWidth) {
      if (currentWidth > 0) {
        const lastCell = current[current.length - 1];

        if (lastCell && lastCell.char === ' ' && !hasVisibleCellStyle(lastCell.style)) {
          current.pop();
        }

        commitLine();
      }

      current.push(...segment.items);

      currentWidth += segment.width;

      continue;
    }

    const hasContent = current.some((item) => item.char !== ' ');

    if (hasContent && maxWidth - currentWidth < 4) {
      commitLine();
    }

    appendHardBroken(segment.items);
  }

  if (current.length > 0 || output.length === 0) {
    output.push(current);
  }

  return output;
};

const hardWrapSingleLine = (line: StyledGrapheme[], maxWidth: number): StyledGrapheme[][] => {
  if (line.length === 0 || maxWidth <= 0) {
    return [line];
  }

  const output: StyledGrapheme[][] = [];

  let current: StyledGrapheme[] = [];

  let currentWidth = 0;

  for (const item of line) {
    if (currentWidth > 0 && currentWidth + item.width > maxWidth) {
      output.push(current);

      current = [];

      currentWidth = 0;
    }

    current.push(item);

    currentWidth += item.width;
  }

  if (current.length > 0 || output.length === 0) {
    output.push(current);
  }

  return output;
};

export const wrapStyledLines = (
  hardLines: StyledGrapheme[][],
  maxWidth: number,
  wrap: WrapMode,
): StyledGrapheme[][] => {
  if (wrap === 'truncate' || wrap === 'truncate-end') {
    return hardLines.map((line) => truncateGraphemeLine(line, maxWidth, 'end'));
  }

  if (wrap === 'truncate-middle') {
    return hardLines.map((line) => truncateGraphemeLine(line, maxWidth, 'middle'));
  }

  if (wrap === 'truncate-start') {
    return hardLines.map((line) => truncateGraphemeLine(line, maxWidth, 'start'));
  }

  if (wrap === 'hard') {
    const wrapped: StyledGrapheme[][] = [];

    for (const line of hardLines) {
      wrapped.push(...hardWrapSingleLine(line, maxWidth));
    }

    return wrapped;
  }

  const wrapped: StyledGrapheme[][] = [];

  for (const line of hardLines) {
    wrapped.push(...wrapSingleLine(line, maxWidth));
  }

  return wrapped;
};
