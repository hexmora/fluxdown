import type { IRehypePlugin, IRemarkPlugin } from '@fluxdown/types';
import type { RootContent } from 'hast';
import type { Root } from 'mdast';
import type { Plugin } from 'unified';

import { ApplyRepairsRemarkPlugin } from '@fluxdown/core-plugins/plugins/remark/apply-repairs';
import { IncompleteListMarkerRepairPlugin } from '@fluxdown/core-plugins/plugins/repair/incomplete-list-marker';
import { PRESET_REPAIR_PLUGINS } from '@fluxdown/core-plugins/presets/repair';
import { last } from '@fluxdown/utils';

import type { HastRoot } from '../../../../../../typings';

import { MarkdownCompiler } from '..';
import { LexerChunker } from '../../../../../base/text-chunker/utils/chunker';

const collectText = (node: HastRoot | RootContent): string => {
  if (node.type === 'text') {
    return node.value;
  }

  if ('children' in node) {
    return node.children.map(collectText).join('');
  }

  return '';
};

const createRemarkPlugin = (suffix: string) => {
  const attached = jest.fn();

  const plugin: Plugin<[], Root, Root> = () => {
    attached();

    return (tree) => {
      const tail = last(tree.children);

      if (tail?.type === 'paragraph') {
        tail.children.push({ type: 'text', value: suffix });
      }
    };
  };

  const instance: IRemarkPlugin = {
    config: {},
    destroy: jest.fn(),
    plugin,
  };

  return { attached, instance };
};

const createRehypePlugin = (suffix: string) => {
  const attached = jest.fn();

  const plugin: Plugin<[], HastRoot, HastRoot> = () => {
    attached();

    return (tree) => {
      tree.children.push({ type: 'text', value: suffix });
    };
  };

  const instance: IRehypePlugin = {
    config: {},
    destroy: jest.fn(),
    plugin,
  };

  return { attached, instance };
};

const listRemarks = (ending: boolean) => [
  new ApplyRepairsRemarkPlugin({
    ending,
    safe: false,
    plugins: [new IncompleteListMarkerRepairPlugin()],
  }),
];

const presetRemarks = (ending: boolean) => [
  new ApplyRepairsRemarkPlugin({
    ending,
    safe: false,
    plugins: PRESET_REPAIR_PLUGINS.map((Plugin) => new Plugin()),
  }),
];

const stripPositions = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(stripPositions);
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== 'position')
      .map(([key, item]) => [key, stripPositions(item)]),
  );
};

const visibleChildren = (tree: HastRoot) =>
  tree.children.filter((node) => node.type !== 'text' || node.value !== '\n');

describe('MarkdownCompiler', () => {
  test.each(['-', '- ', '+', '*', '2.', '--'])(
    'does not leave a phantom paragraph when an indented-code tail becomes a pending list: %s',
    (marker) => {
      const source = '    中文👩‍💻\n\n' + marker;
      const compiler = new MarkdownCompiler();
      const chunks = new LexerChunker().chunk(source);
      const whole = compiler.build({ text: source, remarks: listRemarks(true) });
      const combined = chunks.flatMap((text, index) =>
        visibleChildren(
          compiler.build({ text, remarks: listRemarks(index === chunks.length - 1) }),
        ),
      );

      expect(stripPositions(visibleChildren(whole))).toEqual(stripPositions(combined));
      expect(whole.children.some((node) => node.type === 'element' && node.tagName === 'p')).toBe(
        false,
      );
      expect(
        compiler.build({ text: source, remarks: listRemarks(false) }).children.length,
      ).toBeGreaterThan(whole.children.length);
    },
  );

  test('does not prematurely close preceding unclosed formatting when removing a pending list marker', () => {
    const source = 'lead **未闭合\n\n--';
    const compiler = new MarkdownCompiler();
    const chunks = new LexerChunker().chunk(source);
    const whole = compiler.build({ text: source, remarks: presetRemarks(true) });
    const combined = chunks.flatMap((text, index) =>
      visibleChildren(
        compiler.build({ text, remarks: presetRemarks(index === chunks.length - 1) }),
      ),
    );
    const expected = compiler.build({ text: 'lead **未闭合', remarks: presetRemarks(false) });

    expect(stripPositions(visibleChildren(whole))).toEqual(stripPositions(combined));
    expect(stripPositions(visibleChildren(whole))).toEqual(
      stripPositions(visibleChildren(expected)),
    );
  });

  test('reuses up to four recent processors and promotes hits in LRU order', () => {
    const compiler = new MarkdownCompiler();

    const p1 = createRemarkPlugin('|1');

    const p2 = createRemarkPlugin('|2');

    const p3 = createRemarkPlugin('|3');

    const p4 = createRemarkPlugin('|4');

    const p5 = createRemarkPlugin('|5');

    const rehype = createRehypePlugin('|h');

    const r1 = [p1.instance];

    const r2 = [p2.instance];

    const r3 = [p3.instance];

    const r4 = [p4.instance];

    const r5 = [p5.instance];

    const rehypes = [rehype.instance];

    expect(collectText(compiler.build({ text: 'a', remarks: r1, rehypes }))).toBe('a|1|h');

    expect(collectText(compiler.build({ text: 'b', remarks: r2, rehypes }))).toBe('b|2|h');

    expect(collectText(compiler.build({ text: 'c', remarks: r3, rehypes }))).toBe('c|3|h');

    expect(collectText(compiler.build({ text: 'd', remarks: r4, rehypes }))).toBe('d|4|h');

    expect(p1.attached).toHaveBeenCalledTimes(1);

    expect(p2.attached).toHaveBeenCalledTimes(1);

    expect(p3.attached).toHaveBeenCalledTimes(1);

    expect(p4.attached).toHaveBeenCalledTimes(1);

    expect(rehype.attached).toHaveBeenCalledTimes(4);

    // Hit r1 to promote it above r2 before introducing a fifth configuration.
    expect(collectText(compiler.build({ text: 'a2', remarks: r1, rehypes }))).toBe('a2|1|h');

    expect(collectText(compiler.build({ text: 'd2', remarks: [p4.instance], rehypes }))).toBe(
      'd2|4|h',
    );

    expect(p1.attached).toHaveBeenCalledTimes(1);

    expect(p4.attached).toHaveBeenCalledTimes(1);

    expect(rehype.attached).toHaveBeenCalledTimes(4);

    // Adding r5 evicts the least-recently-used entry (r2) while keeping r1 warm.
    expect(collectText(compiler.build({ text: 'e', remarks: r5, rehypes }))).toBe('e|5|h');

    expect(collectText(compiler.build({ text: 'a3', remarks: r1, rehypes }))).toBe('a3|1|h');

    expect(p1.attached).toHaveBeenCalledTimes(1);

    expect(p5.attached).toHaveBeenCalledTimes(1);

    expect(collectText(compiler.build({ text: 'b2', remarks: r2, rehypes }))).toBe('b2|2|h');

    expect(p2.attached).toHaveBeenCalledTimes(2);
  });

  test('separates cached processors by idPrefix', () => {
    const compiler = new MarkdownCompiler();

    const remark = createRemarkPlugin('|r');

    const remarks = [remark.instance];

    compiler.build({ text: 'hello', remarks, idPrefix: 'doc-a' });

    compiler.build({ text: 'world', remarks, idPrefix: 'doc-b' });

    compiler.build({ text: 'again', remarks, idPrefix: 'doc-a' });

    expect(remark.attached).toHaveBeenCalledTimes(2);
  });
});
