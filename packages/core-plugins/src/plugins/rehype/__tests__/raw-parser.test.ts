import type { Element, Nodes, Root } from 'hast';

import { unified } from 'unified';

import { MarkdownCompiler } from '../../../../../core/src/states/hast/block-compiler/exports';
import { PRESET_REHYPE_PLUGINS } from '../../../presets/rehype';
import { PRESET_REPAIR_PLUGINS } from '../../../presets/repair';
import { ApplyRepairsRemarkPlugin } from '../../remark/apply-repairs';
import { SyntaxMathRemarkPlugin } from '../../remark/syntax-math';
import { RawParserRehypePlugin } from '../raw-parser';
import { unwrapRepairText, wrapRepairText } from '../raw-parser/utils';

const findElement = (root: Nodes, tagName: string): Element | undefined => {
  if (root.type === 'element' && root.tagName === tagName) {
    return root;
  }

  if (!('children' in root)) {
    return undefined;
  }

  for (const child of root.children) {
    const match = findElement(child, tagName);

    if (match) {
      return match;
    }
  }

  return undefined;
};

const containsRawNode = (root: Nodes | { type: 'raw' }): boolean => {
  if (root.type === 'raw') {
    return true;
  }

  return 'children' in root && root.children.some(containsRawNode);
};

describe('RawParserRehypePlugin', () => {
  test('parses embedded HTML into standard HAST before sanitization', () => {
    const root = MarkdownCompiler.build({
      text: 'before <mark data-token="kept">inside</mark> after',
      rehypes: [new RawParserRehypePlugin()],
    });
    const mark = findElement(root, 'mark');

    expect(containsRawNode(root)).toBe(false);
    expect(mark?.properties).toMatchObject({ dataToken: 'kept' });
    expect(mark?.children).toEqual([
      expect.objectContaining({
        type: 'text',
        value: 'inside',
      }),
    ]);

    const paragraph = findElement(root, 'p');

    expect(paragraph?.children.map((node) => node.type)).toEqual(['text', 'element', 'text']);
  });

  test('passes parser configuration to rehype-raw', () => {
    const config = { tagfilter: true };
    const plugin = new RawParserRehypePlugin(config);

    config.tagfilter = false;

    const root = MarkdownCompiler.build({
      text: '<script>alert(1)</script>',
      rehypes: [plugin],
    });

    expect(findElement(root, 'script')).toBeUndefined();
    expect(containsRawNode(root)).toBe(false);
  });
});

test('preserves ending-repair text metadata through raw parsing and the complete rehype preset', () => {
  const source = '$x+\\frac{a}{';
  const tree = MarkdownCompiler.build({
    text: source,
    remarks: [
      new SyntaxMathRemarkPlugin(),
      new ApplyRepairsRemarkPlugin({
        plugins: PRESET_REPAIR_PLUGINS.map((Plugin) => new Plugin()),
        ending: true,
      }),
    ],
    rehypes: PRESET_REHYPE_PLUGINS.map((Plugin) => new Plugin()),
  });

  expect(findElement(tree, 'span')?.children).toEqual([
    expect.objectContaining({ type: 'text', value: 'x+', data: { repairEnding: true } }),
  ]);
  expect(JSON.stringify(tree)).not.toContain('repaired_text');
  expect(findElement(tree, 'span')?.properties).not.toHaveProperty('repairEnding');
});

test('retains text boundaries and metadata inside parsed raw HTML without exposing a DOM marker', () => {
  const original: Root = {
    type: 'root',
    children: [
      { type: 'raw', value: '<span>' },
      { type: 'text', value: 'before ' },
      {
        type: 'text',
        value: '<literal>&entity;',
        data: { repairEnding: true, renderKey: 'stable' },
      },
      { type: 'text', value: ' after' },
      { type: 'raw', value: '</span>' },
    ],
  };
  const snapshot = structuredClone(original);
  const processor = unified();

  for (const Plugin of PRESET_REHYPE_PLUGINS) {
    processor.use(new Plugin().plugin);
  }

  const tree = processor.runSync(original) as Root;

  expect(findElement(tree, 'span')?.children).toEqual([
    expect.objectContaining({ type: 'text', value: 'before ' }),
    snapshot.children[2],
    expect.objectContaining({ type: 'text', value: ' after' }),
  ]);
  expect(original).toEqual(snapshot);
  expect(unwrapRepairText(wrapRepairText(original))).toEqual(snapshot);
  expect(findElement(tree, 'span')?.properties).toEqual({});
  expect(JSON.stringify(tree)).not.toContain('repaired_text');
});

test('combines the internal text wrapper with configured custom pass-through nodes', () => {
  const config = { passThrough: ['customLeaf'] };
  const parser = new RawParserRehypePlugin(config);
  const custom = { type: 'customLeaf', value: 'custom' };
  const repaired = { type: 'text', value: 'pending', data: { repairEnding: true } };
  const tree = { type: 'root', children: [custom, repaired] } as Root;

  config.passThrough.length = 0;

  const result = unified().use(parser.plugin).runSync(tree);

  expect(result).toMatchObject({ children: [custom, repaired] });
  expect(JSON.stringify(result)).not.toContain('repaired_text');
});

test('returns the original tree unchanged when no raw nodes exist', () => {
  const tree: Root = {
    type: 'root',
    children: [
      {
        type: 'element',
        tagName: 'p',
        properties: {},
        children: [{ type: 'text', value: 'pure markdown' }],
      },
    ],
  };

  const result = unified().use(new RawParserRehypePlugin().plugin).runSync(tree);

  expect(result).toBe(tree);
});

test('throws on disallowed unknown node types', () => {
  const tree = {
    type: 'root',
    children: [{ type: 'mdxJsxFlowElement', name: 'Widget' }],
  } as unknown as Root;

  expect(() => unified().use(new RawParserRehypePlugin().plugin).runSync(tree)).toThrow(
    'Cannot compile `mdxJsxFlowElement` node',
  );
});

test('parses void elements, HTML non-void self-closing tags, and SVG namespace elements', () => {
  const htmlTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [{ type: 'raw', value: '<div/>hello<br/>world' }],
    } as Root) as Root;

  expect(htmlTree.children).toEqual([
    {
      type: 'element',
      tagName: 'div',
      properties: {},
      children: [
        { type: 'text', value: 'hello' },
        { type: 'element', tagName: 'br', properties: {}, children: [] },
        { type: 'text', value: 'world' },
      ],
    },
  ]);

  const svgTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        {
          type: 'raw',
          value: '<svg viewBox="0 0 10 10"><path d="M0 0"/><linearGradient id="g"/></svg>',
        },
      ],
    } as Root) as Root;

  expect(svgTree.children).toEqual([
    {
      type: 'element',
      tagName: 'svg',
      properties: { viewBox: '0 0 10 10' },
      children: [
        { type: 'element', tagName: 'path', properties: { d: 'M0 0' }, children: [] },
        {
          type: 'element',
          tagName: 'linearGradient',
          properties: { id: 'g' },
          children: [],
        },
      ],
    },
  ]);
});

test('normalizes attributes, entities, boolean flags, and duplicate first-wins semantics', () => {
  const tree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        {
          type: 'raw',
          value:
            '<img src="a&amp;b=1&copy=2" alt="&#x41;&#66;&copy;" disabled tabindex="0" class="a  b" /><input type="checkbox" checked readonly="" /><a href="https://good.com" href="javascript:evil">ok</a>',
        },
      ],
    } as Root) as Root;

  expect(tree.children).toEqual([
    {
      type: 'element',
      tagName: 'img',
      properties: {
        src: 'a&b=1&copy=2',
        alt: 'AB©',
        disabled: true,
        tabIndex: 0,
        className: ['a', 'b'],
      },
      children: [],
    },
    {
      type: 'element',
      tagName: 'input',
      properties: { type: 'checkbox', checked: true, readOnly: true },
      children: [],
    },
    {
      type: 'element',
      tagName: 'a',
      properties: { href: 'https://good.com' },
      children: [{ type: 'text', value: 'ok' }],
    },
  ]);
});

test('handles rawtext, rcdata, implicit closing, comments, template, and incomplete streaming tags', () => {
  const rawtextTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        {
          type: 'raw',
          value: '<style>a < b &amp; <span></style><textarea><b>&amp;</b></textarea>',
        },
      ],
    } as Root) as Root;

  expect(findElement(rawtextTree, 'style')?.children).toEqual([
    { type: 'text', value: 'a < b &amp; <span>' },
  ]);
  expect(findElement(rawtextTree, 'textarea')?.children).toEqual([
    { type: 'text', value: '<b>&</b>' },
  ]);

  const autoCloseTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [{ type: 'raw', value: '<ul><li>1<li>2</ul><p>a<div>b</div>' }],
    } as Root) as Root;

  expect(findElement(autoCloseTree, 'ul')?.children).toHaveLength(2);
  expect(autoCloseTree.children.map((n) => (n.type === 'element' ? n.tagName : n.type))).toEqual([
    'ul',
    'p',
    'div',
  ]);

  const streamingTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        {
          type: 'raw',
          value:
            '<!DOCTYPE html><!-- hi --><?pi?>a < b <123> <template><b>t</b></template> <span class="x',
        },
      ],
    } as Root) as Root;

  expect(streamingTree.children[0]).toEqual({ type: 'comment', value: ' hi ' });
  expect(streamingTree.children[1]).toEqual({ type: 'comment', value: '?pi?' });
  expect(streamingTree.children[2]).toEqual({ type: 'text', value: 'a < b <123> ' });
  expect(findElement(streamingTree, 'template')?.content?.children).toEqual([
    {
      type: 'element',
      tagName: 'b',
      properties: {},
      children: [{ type: 'text', value: 't' }],
    },
  ]);
});

test('omits whitespace-only text children inside table structural containers', () => {
  const tableTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'table',
          properties: {},
          children: [
            { type: 'text', value: '\n' },
            {
              type: 'element',
              tagName: 'tbody',
              properties: {},
              children: [
                { type: 'text', value: '\n' },
                {
                  type: 'element',
                  tagName: 'tr',
                  properties: {},
                  children: [
                    { type: 'text', value: '\n' },
                    {
                      type: 'element',
                      tagName: 'td',
                      properties: {},
                      children: [{ type: 'text', value: 'A' }],
                    },
                    { type: 'text', value: '\n' },
                  ],
                },
                { type: 'text', value: '\n' },
              ],
            },
            { type: 'text', value: '\n' },
          ],
        },
      ],
    } as Root) as Root;

  const table = findElement(tableTree, 'table');
  const tbody = findElement(tableTree, 'tbody');
  const row = findElement(tableTree, 'tr');

  expect(table?.children.map((child) => child.type)).toEqual(['element']);
  expect(tbody?.children.map((child) => child.type)).toEqual(['element']);
  expect(row?.children.map((child) => child.type)).toEqual(['element']);

  const rawTableTree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        { type: 'raw', value: '<table>\n<tbody>\n<tr>\n<td>1</td>\n</tr>\n</tbody>\n</table>' },
      ],
    } as Root) as Root;

  expect(findElement(rawTableTree, 'table')?.children.map((child) => child.type)).toEqual([
    'element',
  ]);
  expect(findElement(rawTableTree, 'tbody')?.children.map((child) => child.type)).toEqual([
    'element',
  ]);
  expect(findElement(rawTableTree, 'tr')?.children.map((child) => child.type)).toEqual(['element']);
});

test('coalesces adjacent plain text siblings without merging metadata-bearing text nodes', () => {
  const tree = unified()
    .use(new RawParserRehypePlugin().plugin)
    .runSync({
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'p',
          properties: {},
          children: [
            { type: 'text', value: 'First line.' },
            { type: 'element', tagName: 'br', properties: {}, children: [] },
            { type: 'text', value: '\n' },
            { type: 'text', value: 'Next line.' },
            { type: 'text', value: 'tail', data: { repairEnding: true } },
          ],
        },
      ],
    } as Root) as Root;

  expect(findElement(tree, 'p')?.children).toEqual([
    { type: 'text', value: 'First line.' },
    { type: 'element', tagName: 'br', properties: {}, children: [] },
    { type: 'text', value: '\nNext line.' },
    { type: 'text', value: 'tail', data: { repairEnding: true } },
  ]);
});
