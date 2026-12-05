import type { Root } from 'mdast';

import { PluginPriority } from '@fluxdown/types';
import { first, last } from 'lodash-es';

import {
  getAstProcessorByPlugins,
  parseMarkdown,
  stripPositions,
  walkMdast,
} from '../../remark/__tests__/utils';
import { ApplyRepairsRemarkPlugin } from '../../remark/apply-repairs';
import { SyntaxPolicyRemarkPlugin } from '../../remark/syntax-policy';
import { IncompleteCodeFenceRepairPlugin } from '../incomplete-code-fence';
import { paragraph, repairMarkdown, root, runRepairs } from './utils';

describe('IncompleteCodeFenceRepairPlugin', () => {
  test('exposes a matching stable key and ending-only config', () => {
    const plugin = new IncompleteCodeFenceRepairPlugin();

    expect(IncompleteCodeFenceRepairPlugin.key).toBe('repair-incomplete-code-fence');
    expect(plugin.config).toMatchObject({
      ending: true,
      priority: PluginPriority.Default,
    });
  });

  test('removes a partial closing fence parsed into a trailing code block', () => {
    const tree: Root = root([
      paragraph([{ type: 'text', value: 'prefix' }]),
      {
        type: 'code',
        value: 'console.log(123)\n``',
        data: { source: '```\nconsole.log(123)\n``' },
      },
    ]);
    const result = runRepairs(tree, new IncompleteCodeFenceRepairPlugin());

    expect(last(result.children)).toMatchObject({
      type: 'code',
      value: 'console.log(123)',
    });
  });

  test.each([
    ['tail\n`', 'tail\n'],
    ['tail\n``', 'tail\n'],
  ])('removes a partial opening fence parsed as tail text', (value, expected) => {
    const tree = root([paragraph([{ type: 'text', value, data: { source: value } }])]);
    const result = runRepairs(tree, new IncompleteCodeFenceRepairPlugin());
    const container = first(result.children);

    expect(container?.type === 'paragraph' ? last(container.children) : undefined).toMatchObject({
      type: 'text',
      value: expected,
    });
  });

  test.each([
    ['start\n```\ncode\n``', 'code'],
    ['start\n```\ncode\n`', 'code'],
    ['start\n```\ncode\n', 'code'],
    ['start\n```\nco', 'co'],
  ])('normalizes an incomplete fenced-code markdown tail', (source, expected) => {
    const result = repairMarkdown(source, new IncompleteCodeFenceRepairPlugin());

    expect(last(result.children)).toMatchObject({ type: 'code', value: expected });
  });

  test('keeps a complete fenced code block unchanged', () => {
    const source = '```ts\nconst value = 1;\n```';
    const tree = repairMarkdown(source, new IncompleteCodeFenceRepairPlugin(), {
      ending: false,
    });

    expect(runRepairs(tree, new IncompleteCodeFenceRepairPlugin())).toEqual(tree);
  });

  test('does not treat tilde code content as a partial backtick fence', () => {
    const tree = root([{ type: 'code', value: 'content\n~~', lang: null, meta: null }]);

    expect(runRepairs(tree, new IncompleteCodeFenceRepairPlugin())).toEqual(tree);
  });

  test('keeps legitimate inline backticks at the end of code content', () => {
    const tree = root([{ type: 'code', value: 'const marker = ``', lang: 'ts' }]);

    expect(runRepairs(tree, new IncompleteCodeFenceRepairPlugin())).toEqual(tree);
  });
  test.each([
    ['~~~\ncode\n~~', 'code'],
    ['````\ncode\n```', 'code'],
    ['~~~~~\ncode\n~~~~', 'code'],
    ['```\ncode\n  ``', 'code'],
    ['> ~~~\n> code\n> ~~', 'code'],
  ])('uses the actual opening fence to repair a partial closer: %s', (source, value) => {
    const tree = repairMarkdown(source, new IncompleteCodeFenceRepairPlugin());
    const block = tree.children[0];
    const code = block?.type === 'blockquote' ? block.children[0] : block;

    expect(code).toMatchObject({ type: 'code', value });
  });

  test.each([
    '~~~\ncode\n``',
    '```\ncode\n~~',
    '    code\n    ``',
    '```\ncode\n``\n',
    '```\ncode\n``\n```',
    '~~~\ncode\n~~\n~~~',
    '```\ncode\n    ``',
  ])('preserves disambiguated or non-fence code content: %s', (source) => {
    expect(repairMarkdown(source, new IncompleteCodeFenceRepairPlugin())).toEqual(
      repairMarkdown(source, []),
    );
  });

  test.each([
    ['  ```\n  中文🙂\n', '  ', '    ', '``', '  ``'],
    ['> - item\r\n>\r\n>    ~~~~~\r\n>    中文🙂\r\n', '>      ', '>       ', '~~~', '   ~~~'],
    ['- > item\n  >\n  >  ````\n  >  中文🙂\n', '  >    ', '  >     ', '```', '   ```'],
    ['  ````\r  中文🙂\r', '   ', '\t', '``', '  ``'],
    ['```\n中文🙂\n', '   ', '    ', '``', '    ``'],
    ['    - item\n\n      ```\n      中文🙂\n', '      ', '          ', '``', '    ``'],
  ])(
    'follows actual indentedCode policy for opening and closing fences: %j',
    (start, validIndent, literalIndent, marker, literal) => {
      const eol = /\r\n|\r|\n/.exec(start)?.[0];

      const code = (tail: string, indentedCode: boolean) => {
        const values: string[] = [];

        walkMdast(
          parseMarkdown(start + tail, [
            new SyntaxPolicyRemarkPlugin({ indentedCode }),
            new ApplyRepairsRemarkPlugin({
              plugins: [new IncompleteCodeFenceRepairPlugin()],
              ending: true,
              safe: false,
            }),
          ]),
          (node) => {
            if (node.type === 'code') {
              values.push(node.value);
            }
          },
        );

        return values;
      };

      if (!start.startsWith('    ')) {
        expect(code(validIndent + marker, true)).toEqual(['中文🙂']);
        expect(code(literalIndent + marker, true)).toEqual(['中文🙂' + eol + literal]);
      }

      expect(code(literalIndent + marker, false)).toEqual(['中文🙂']);
    },
  );

  test.each([
    '   ```\n   code\n\t``',
    ' ```\n code\n \t``',
    '>    ```\n>    code\n>     ``',
    '  - item\n\n       ```\n       code\n        ``',
    '- outer\n  - inner\n\n       ```\n       code\n        ``',
    '- - item\n\n       ```\n       code\n        ``',
  ])('falls back to pure provenance when positions and parser capture are absent: %s', (source) => {
    const original = stripPositions(repairMarkdown(source, []));

    expect(runRepairs(original, new IncompleteCodeFenceRepairPlugin())).toEqual(original);
    expect(runRepairs(structuredClone(original), new IncompleteCodeFenceRepairPlugin())).toEqual(
      original,
    );
  });

  test.each([
    '- item\n\n  ```\n  code\n\t``',
    '  - ```\n    code\n    ``',
    '- - ```\n    code\n    ``',
    '>\t```\n>\tcode\n>\t``',
  ])('recognizes container indentation and tab stops without parser capture: %s', (source) => {
    const values: string[] = [];

    walkMdast(repairMarkdown(source, new IncompleteCodeFenceRepairPlugin()), (node) => {
      if (node.type === 'code') {
        values.push(node.value);
      }
    });

    expect(values).toEqual(['code']);
  });

  test('preserves a configured mdast line-prefix handler', () => {
    const linePrefix = jest.fn();
    const processor = getAstProcessorByPlugins({
      remarks: [
        new ApplyRepairsRemarkPlugin({
          ending: true,
          plugins: [new IncompleteCodeFenceRepairPlugin()],
          safe: false,
        }),
      ],
    });

    Object.assign(processor.data(), { fromMarkdownExtensions: [{ exit: { linePrefix } }] });

    const source = '  ```\n  body\n    ``';
    const tree = processor.runSync(processor.parse(source), source);

    expect(linePrefix).toHaveBeenCalled();
    expect(tree).toMatchObject({ children: [{ type: 'code', value: 'body\n  ``' }] });
  });
});
