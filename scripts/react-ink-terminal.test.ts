import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { InkNode } from '../website/react-ink/type.ts';

import {
  createGraphemeSegmenter,
  getGraphemeWidth,
  runsToHardLines,
  wrapStyledLines,
} from '../website/react-ink/chars.ts';
import { TerminalGrid } from '../website/react-ink/grid.ts';
import { renderInkTreeToGrid } from '../website/react-ink/layout.ts';

const lineDisplayWidth = (line: string): number => {
  const segmenter = createGraphemeSegmenter();

  const hardLines = runsToHardLines([{ text: line, style: {} }], segmenter);

  return hardLines[0].reduce((sum, item) => sum + item.width, 0);
};

test('measures grapheme widths matching real Ink terminal columns', () => {
  assert.equal(getGraphemeWidth('a'), 1);

  assert.equal(getGraphemeWidth('─'), 1);

  assert.equal(getGraphemeWidth('╭'), 1);

  assert.equal(getGraphemeWidth('☑'), 1);

  assert.equal(getGraphemeWidth('☐'), 1);

  assert.equal(getGraphemeWidth('▣'), 1);

  assert.equal(getGraphemeWidth('▌'), 1);

  assert.equal(getGraphemeWidth('∑'), 1);

  assert.equal(getGraphemeWidth('中'), 2);

  assert.equal(getGraphemeWidth('，'), 2);

  assert.equal(getGraphemeWidth('あ'), 2);

  assert.equal(getGraphemeWidth('한'), 2);

  assert.equal(getGraphemeWidth('🚀'), 2);

  assert.equal(getGraphemeWidth('✅'), 2);

  assert.equal(getGraphemeWidth('⚠️'), 2);

  assert.equal(getGraphemeWidth('\u200B'), 0);
});

test('renders Unicode borders, heading dividers, blockquotes, and horizontal rules', () => {
  const tree: InkNode = {
    kind: 'box',
    props: { flexDirection: 'column' },
    children: [
      {
        kind: 'box',
        props: {
          borderBottom: true,
          borderLeft: false,
          borderRight: false,
          borderTop: false,
          borderStyle: 'single',
          flexDirection: 'column',
          marginBottom: 1,
        },
        children: [
          { kind: 'text', runs: [{ text: 'Title', style: { bold: true } }], wrap: 'wrap' },
        ],
      },
      {
        kind: 'box',
        props: {
          borderBottom: false,
          borderLeft: true,
          borderRight: false,
          borderTop: false,
          borderStyle: 'single',
          flexDirection: 'column',
          marginBottom: 1,
          paddingLeft: 1,
        },
        children: [
          {
            kind: 'text',
            runs: [{ text: 'Quoted text that wraps cleanly onto two rows', style: {} }],
            wrap: 'wrap',
          },
        ],
      },
      {
        kind: 'box',
        props: {
          borderBottom: true,
          borderLeft: false,
          borderRight: false,
          borderTop: false,
          borderStyle: 'single',
        },
        children: [],
      },
    ],
  };

  const lines = renderInkTreeToGrid(tree, 28).toPlainText().split('\n');

  assert.equal(lines[0], 'Title');

  assert.equal(lines[1], '─'.repeat(28));

  assert.equal(lines[2], '');

  assert.ok(lines[3].startsWith('│ Quoted text'));

  assert.ok(lines[4].startsWith('│ '));

  assert.equal(lines[lines.length - 1], '─'.repeat(28));
});

test('aligns rounded code blocks, tables with CJK cells, and right borders to exact columns', () => {
  const cols = 48;

  const tree: InkNode = {
    kind: 'box',
    props: { flexDirection: 'column' },
    children: [
      {
        kind: 'box',
        props: { borderStyle: 'round', flexDirection: 'column', marginBottom: 1 },
        children: [
          {
            kind: 'box',
            props: {
              borderBottom: true,
              borderLeft: false,
              borderRight: false,
              borderTop: false,
              borderStyle: 'single',
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingX: 1,
            },
            children: [
              { kind: 'text', runs: [{ text: 'ts', style: { bold: true } }], wrap: 'wrap' },
              { kind: 'text', runs: [{ text: 'UTF-8', style: {} }], wrap: 'wrap' },
            ],
          },
          {
            kind: 'box',
            props: { flexDirection: 'column', paddingX: 1 },
            children: [
              {
                kind: 'text',
                runs: [{ text: 'function ok() {\n  return true;\n}', style: {} }],
                wrap: 'wrap',
              },
            ],
          },
        ],
      },
      {
        kind: 'box',
        props: { borderStyle: 'round', flexDirection: 'column' },
        children: [
          {
            kind: 'box',
            props: {
              borderBottom: true,
              borderLeft: false,
              borderRight: false,
              borderTop: false,
              borderStyle: 'single',
              flexDirection: 'column',
            },
            children: [
              {
                kind: 'box',
                props: { flexDirection: 'row' },
                children: [
                  {
                    kind: 'box',
                    props: { flexBasis: 0, flexGrow: 1, justifyContent: 'flex-start', paddingX: 1 },
                    children: [{ kind: 'text', runs: [{ text: '内容', style: {} }], wrap: 'wrap' }],
                  },
                  {
                    kind: 'box',
                    props: { flexBasis: 0, flexGrow: 1, justifyContent: 'center', paddingX: 1 },
                    children: [{ kind: 'text', runs: [{ text: '体验', style: {} }], wrap: 'wrap' }],
                  },
                  {
                    kind: 'box',
                    props: { flexBasis: 0, flexGrow: 1, justifyContent: 'flex-end', paddingX: 1 },
                    children: [{ kind: 'text', runs: [{ text: '状态', style: {} }], wrap: 'wrap' }],
                  },
                ],
              },
            ],
          },
          {
            kind: 'box',
            props: { flexDirection: 'row' },
            children: [
              {
                kind: 'box',
                props: { flexBasis: 0, flexGrow: 1, justifyContent: 'flex-start', paddingX: 1 },
                children: [{ kind: 'text', runs: [{ text: '流式', style: {} }], wrap: 'wrap' }],
              },
              {
                kind: 'box',
                props: { flexBasis: 0, flexGrow: 1, justifyContent: 'center', paddingX: 1 },
                children: [{ kind: 'text', runs: [{ text: '逐词渐显', style: {} }], wrap: 'wrap' }],
              },
              {
                kind: 'box',
                props: { flexBasis: 0, flexGrow: 1, justifyContent: 'flex-end', paddingX: 1 },
                children: [{ kind: 'text', runs: [{ text: '☑ OK', style: {} }], wrap: 'wrap' }],
              },
            ],
          },
        ],
      },
    ],
  };

  const grid = renderInkTreeToGrid(tree, cols);

  const lines = grid.toPlainText().split('\n');

  assert.equal(lines[0], `╭${'─'.repeat(cols - 2)}╮`);

  assert.equal(lines[1], `│ ts${' '.repeat(cols - 11)}UTF-8 │`);

  assert.equal(lines[2], `│${'─'.repeat(cols - 2)}│`);

  // Leading indentation inside code blocks is preserved verbatim.
  assert.ok(lines[4].startsWith('│   return true;'));

  for (const line of lines) {
    if (line.length === 0) {
      continue;
    }

    assert.equal(lineDisplayWidth(line), cols, `row width mismatch: ${line}`);
  }

  // Wide CJK glyphs emit 2ch fixed cells while box-drawing borders coalesce into a single span.
  const rows = grid.toRows();

  assert.equal(rows[0].spans.length, 1);

  assert.equal(rows[0].spans[0].cellWidth, undefined);

  const tableBodyRow = rows[rows.length - 2];

  const wideSpans = tableBodyRow.spans.filter((span) => span.cellWidth === 2);

  const symbolSpans = tableBodyRow.spans.filter((span) => span.cellWidth === 1);

  assert.ok(wideSpans.some((span) => span.text === '流'));

  assert.ok(symbolSpans.some((span) => span.text === '☑'));
});

test('keeps fixed-width list markers intact while wrapping long list bodies', () => {
  const tree: InkNode = {
    kind: 'box',
    props: { flexDirection: 'row' },
    children: [
      {
        kind: 'box',
        props: { flexShrink: 0, marginRight: 1, width: 2 },
        children: [{ kind: 'text', runs: [{ text: '1.', style: {} }], wrap: 'wrap' }],
      },
      {
        kind: 'box',
        props: { flexDirection: 'column', flexGrow: 1, flexShrink: 1 },
        children: [
          {
            kind: 'text',
            runs: [{ text: 'First line wraps cleanly under the body column', style: {} }],
            wrap: 'wrap',
          },
        ],
      },
    ],
  };

  const lines = renderInkTreeToGrid(tree, 24).toPlainText().split('\n');

  assert.ok(lines[0].startsWith('1. First'));

  assert.ok(lines[1].startsWith('   '));

  for (const line of lines) {
    assert.ok(lineDisplayWidth(line) <= 24);
  }
});

test('supports truncation modes and cleans up overwritten wide character cells', () => {
  const segmenter = createGraphemeSegmenter();

  const hardLines = runsToHardLines([{ text: 'abcdefghijkl', style: {} }], segmenter);

  const end = wrapStyledLines(hardLines, 6, 'truncate-end')[0]
    .map((item) => item.char)
    .join('');

  const middle = wrapStyledLines(hardLines, 6, 'truncate-middle')[0]
    .map((item) => item.char)
    .join('');

  const start = wrapStyledLines(hardLines, 6, 'truncate-start')[0]
    .map((item) => item.char)
    .join('');

  assert.equal(end, 'abcde…');

  assert.equal(middle, 'ab…jkl');

  assert.equal(start, '…hijkl');

  const grid = new TerminalGrid(6, 1);

  grid.writeGrapheme(0, 0, '中', 2, {});

  grid.writeGrapheme(2, 0, '文', 2, {});

  // Overwriting the trailing continuation cell of '中' clears its leading cell cleanly.
  grid.writeGrapheme(1, 0, 'X', 1, {});

  assert.equal(grid.toPlainText(), ' X文');
});
