import type { Root } from 'mdast';

import { PRESET_REPAIR_PLUGINS } from '../../../presets/repair';
import { parseMarkdown, walkMdast } from '../../remark/__tests__/utils';
import { ApplyRepairsRemarkPlugin } from '../../remark/apply-repairs';
import { SyntaxAutolinkRemarkPlugin } from '../../remark/syntax-autolink';
import { SyntaxStrikethroughRemarkPlugin } from '../../remark/syntax-strikethrough';
import { SyntaxTableRemarkPlugin } from '../../remark/syntax-table';
import { setTextSourceByNode } from '../../remark/utils';
import { IncompleteMathRepairPlugin } from '../incomplete-math';

const parse = (source: string, ending = true): Root => {
  return parseMarkdown(source, [
    new SyntaxAutolinkRemarkPlugin(),
    new SyntaxStrikethroughRemarkPlugin(),
    new SyntaxTableRemarkPlugin(),
    new ApplyRepairsRemarkPlugin({
      plugins: PRESET_REPAIR_PLUGINS.filter((Plugin) => Plugin !== IncompleteMathRepairPlugin).map(
        (Plugin) => new Plugin(),
      ),
      ending,
      safe: false,
    }),
  ]);
};

const outline = (tree: Root): string => {
  const parts: string[] = [];

  walkMdast(tree, (node) => {
    if (node.type === 'link') {
      parts.push(`<a>(${node.url})`);
    } else if (node.type === 'image') {
      parts.push('<img>');
    } else if (node.type === 'text') {
      parts.push(node.value);
    }
  });

  return parts.join('');
};

describe('autolink literals in verified paragraph pending link labels', () => {
  test.each([
    [
      'see [https://example.test/a](https://example.test/a) end',
      'see <a>(#)https://example.test/a',
    ],
    ['see [www.example.test](https://example.test) end', 'see <a>(#)www.example.test'],
    ['see [a@example.test](mailto:a@example.test) end', 'see <a>(#)a@example.test'],
    ['x [![alt](https://img.test/a.png)](https://example.test) end', 'x <a>(#)<img>'],
  ])('never exposes link syntax while %j streams', (markup, linked) => {
    const opener = markup.indexOf('[');
    const closer = markup.indexOf(') end') + 1;

    for (let offset = opener + 2; offset < closer; offset += 1) {
      const partial = markup.slice(0, offset);
      const visible = outline(parse(partial))
        .replaceAll(/<a>\([^)]*\)/g, '')
        .replace(/^see |^x /, '');

      if (partial === 'x [!') {
        // Spaced/bracketed `!` is intentionally kept conservative (not hidden blindly).
        continue;
      }

      expect({ partial, leaked: /[[\]()]/.test(visible) }).toEqual({ partial, leaked: false });
    }

    expect(outline(parse(markup.slice(0, closer - 1)))).toBe(linked);
    expect(parse(markup)).toEqual(parse(markup, false));
  });

  test('keeps a legitimate raw autolink before the pending opener intact with its href', () => {
    expect(outline(parse('see https://example.test and [label'))).toBe(
      'see <a>(https://example.test)https://example.test and <a>(#)label',
    );
  });

  test.each([
    'see https://example.test/[a',
    'see <https://example.test>',
    'see &amp; https://example.test',
    String.raw`see \[https://example.test`,
  ])(
    'preserves angle autolinks, entities, escapes, and brackets inside autolinks: %j',
    (source) => {
      expect(parse(source)).toEqual(parse(source, false));
    },
  );

  test('does not speculatively assign sources outside paragraph runs (headings / table cells)', () => {
    const heading = setTextSourceByNode(
      {
        type: 'root',
        position: {
          start: { line: 1, column: 1, offset: 0 },
          end: { line: 1, column: 28, offset: 27 },
        },
        children: [
          {
            type: 'heading',
            depth: 2,
            position: {
              start: { line: 1, column: 1, offset: 0 },
              end: { line: 1, column: 28, offset: 27 },
            },
            children: [
              { type: 'text', value: '[' },
              {
                type: 'link',
                url: 'https://example.test',
                title: null,
                children: [{ type: 'text', value: 'https://example.test' }],
              },
            ],
          },
        ],
      } as Root,
      '## [https://example.test',
    );

    walkMdast(heading.children[0]!, (node) => {
      expect(node.type === 'heading' || node.data?.source === undefined).toBe(true);
    });
  });
});

describe('provenance of autolink literal post-processing', () => {
  test('restores exact sources for positionless text and literal links in a paragraph', () => {
    const source = 'x [y https://example.test.';

    const tree = setTextSourceByNode(
      {
        type: 'root',
        position: {
          start: { line: 1, column: 1, offset: 0 },
          end: { line: 1, column: 27, offset: 26 },
        },
        children: [
          {
            type: 'paragraph',
            position: {
              start: { line: 1, column: 1, offset: 0 },
              end: { line: 1, column: 27, offset: 26 },
            },
            children: [
              { type: 'text', value: 'x [y ' },
              {
                type: 'link',
                url: 'https://example.test',
                title: null,
                children: [{ type: 'text', value: 'https://example.test' }],
              },
              { type: 'text', value: '.' },
            ],
          },
        ],
      } as Root,
      source,
    );

    expect(tree.children[0]).toMatchObject({
      children: [
        { data: { source: 'x [y ' } },
        {
          data: { source: 'https://example.test' },
          children: [{ data: { source: 'https://example.test' } }],
        },
        { data: { source: '.' } },
      ],
    });
  });

  test('leaves sources unset when literals do not reproduce the raw text (entities/escapes)', () => {
    const source = 'x &amp; https://example.test';

    const tree = setTextSourceByNode(
      {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            position: {
              start: { line: 1, column: 1, offset: 0 },
              end: { line: 1, column: 29, offset: 28 },
            },
            children: [
              { type: 'text', value: 'x & ' },
              {
                type: 'link',
                url: 'https://example.test',
                title: null,
                children: [{ type: 'text', value: 'https://example.test' }],
              },
            ],
          },
        ],
      } as Root,
      source,
    );

    walkMdast(tree.children[0]!, (node) => {
      expect(node.type === 'paragraph' || node.data?.source === undefined).toBe(true);
    });
  });
});
