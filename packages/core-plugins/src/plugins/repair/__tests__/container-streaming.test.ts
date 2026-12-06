import type { Parent, Root, RootContent } from 'mdast';

import { sortBy } from 'lodash-es';

import { PRESET_REPAIR_PLUGINS } from '../../../presets/repair';
import { parseMarkdown } from '../../remark/__tests__/utils';
import { ApplyRepairsRemarkPlugin } from '../../remark/apply-repairs';
import { SyntaxAutolinkRemarkPlugin } from '../../remark/syntax-autolink';
import { SyntaxStrikethroughRemarkPlugin } from '../../remark/syntax-strikethrough';
import { SyntaxTableRemarkPlugin } from '../../remark/syntax-table';
import { IncompleteEmphasisRepairPlugin } from '../incomplete-emphasis';
import { IncompleteMathRepairPlugin } from '../incomplete-math';
import { IncompleteStrongRepairPlugin } from '../incomplete-strong';
import { paragraph, root, runRepairs } from './utils';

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

const FORMATTING = new Set(['emphasis', 'strong', 'delete', 'inlineCode', 'link']);

const tokens = (node: Parent | RootContent, roles: string[] = []): unknown[] => {
  const nextRoles = FORMATTING.has(node.type) ? sortBy([...roles, node.type]) : roles;

  if ('value' in node) {
    return Array.from(node.value.replaceAll(/\s/g, ''), (value) => ({ value, roles: nextRoles }));
  }

  if (node.type === 'image' && 'alt' in node) {
    return [{ image: node.alt, roles: nextRoles }];
  }

  return 'children' in node ? node.children.flatMap((child) => tokens(child, nextRoles)) : [];
};

const CONTAINERS = [
  ['an ordered list item', '1. lead\n   '],
  ['a bullet list item', '- lead\n  '],
  ['a block quote', '> lead\n> '],
  ['a quoted list item', '> - lead\n>   '],
  ['an indented continuation line', 'lead\n   '],
];

describe('repairs on continuation lines of container paragraphs', () => {
  test.each(
    CONTAINERS.flatMap(([name, prefix]) =>
      [
        '~~[alpha](https://example.test)~~ tail',
        '**[alpha](https://example.test)** tail',
        '*![alpha](https://example.test/a.png)* tail',
        '~~**alpha** `beta`~~ tail',
        '中文 ~~[链接](https://x.test)~~，结束',
      ].map((markup) => [name!, prefix!, markup] as const),
    ),
  )('matches a root paragraph in %s through every prefix of %j', (_name, prefix, markup) => {
    const points = Array.from(markup);

    for (const partial of points.map((_point, index) => points.slice(0, index + 1).join(''))) {
      expect({ partial, tokens: tokens(parse(prefix + partial)) }).toEqual({
        partial,
        tokens: tokens(parse('lead\n' + partial)),
      });
    }

    expect(parse(prefix + markup)).toEqual(parse(prefix + markup, false));
  });

  test('hides a pending piped table header inside a quoted nested list', () => {
    const source = '> value🇨🇳\n> - 表格\n>   - 日本語\n>     | h1 | h2 |';

    expect(tokens(parse(source))).toEqual(tokens(parse('> value🇨🇳\n> - 表格\n>   - 日本語')));
  });
});

const visible = (source: string): string => {
  return (tokens(parse(source)) as Array<{ value?: string }>).map(({ value }) => value).join('');
};

describe('open delimiters inside pass-created repair formatting', () => {
  test.each([
    ['x __**ab_', 'xab'],
    ['x __~~**ab_', 'xab'],
    ['> q\n> x __~~**ab_', 'qxab'],
    ['x *[「*t', 'x「t'],
    ['v，~~*~', 'v，'],
    ['v，~~*~a', 'v，a'],
  ])('hides every open marker of %j', (source, expected) => {
    expect(visible(source)).toBe(expected);
  });

  test('does not re-enter legitimate source-less Link or Strong nodes created outside this pass', () => {
    const tree = root([
      paragraph([
        { type: 'text', value: '*open ', data: { source: '*open ' } },
        {
          type: 'link',
          url: 'https://example.test',
          title: null,
          children: [{ type: 'text', value: '*kept', data: { source: '*kept' } }],
        },
      ]),
    ]);

    const result = runRepairs(tree, new IncompleteEmphasisRepairPlugin());

    expect(result).toMatchObject({
      children: [
        {
          type: 'paragraph',
          children: [
            {
              type: 'emphasis',
              children: [
                { type: 'text', value: 'open ' },
                {
                  type: 'link',
                  url: 'https://example.test',
                  children: [{ type: 'text', value: '*kept' }],
                },
              ],
            },
          ],
        },
      ],
    });

    const strongTree = root([
      paragraph([
        { type: 'text', value: '**open ', data: { source: '**open ' } },
        {
          type: 'strong',
          children: [{ type: 'text', value: '**kept', data: { source: '**kept' } }],
        },
      ]),
    ]);

    expect(runRepairs(strongTree, new IncompleteStrongRepairPlugin())).toMatchObject({
      children: [
        {
          type: 'paragraph',
          children: [
            {
              type: 'strong',
              children: [
                { type: 'text', value: 'open ' },
                {
                  type: 'strong',
                  children: [{ type: 'text', value: '**kept' }],
                },
              ],
            },
          ],
        },
      ],
    });
  });
});
