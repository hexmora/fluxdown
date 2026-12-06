import type { IBlockState } from '@fluxdown/types';
import type { ElementContent, Parent } from 'hast';

import { D, MutableState, render, S } from 'stative';

import type { HastRoot } from '../../../typings';

import { Core } from '..';
import { BaseRenderer } from '../../../externals';

type Block = IBlockState<HastRoot>;

class TreeRenderer extends BaseRenderer<HastRoot, ElementContent, Parent, Block> {
  protected renderItem(block: Block) {
    return block;
  }
}

const createStream = (chunk: boolean, indentedCode = true) => {
  const text = MutableState.of('');
  const core = render(
    S([
      Core<Block>,
      {
        Renderer: D(TreeRenderer),
        text,
        build: {
          repair: true,
          repairEnding: true,
          tex: true,
          footnote: false,
          indentedCode,
          setextHeading: indentedCode,
          chunk,
        },
        patches: [],
        renders: [],
      },
    ]),
  );

  return {
    next(prefix: string) {
      text.next(prefix);

      return core.value.value.flatMap(({ value }) =>
        value.value.children.filter((node) => node.type === 'element'),
      );
    },
    destroy() {
      core.destroy();
      text.destroy();
    },
  };
};

const withoutPositions = (tree: ReturnType<ReturnType<typeof createStream>['next']>) =>
  JSON.parse(JSON.stringify(tree, (key, value) => (key === 'position' ? undefined : value)));

test.each([' ', '\t'])(
  'keeps a list and its nested code together when its first item resembles a GFM delimiter (%j)',
  (separator) => {
    const prelude = '# 前言\n\n旧段落。\n\n';
    const document =
      prelude +
      '甲 | 乙\n-' +
      separator +
      '| -\n一 | 二\n    续行🙂\n- 下一项\n  > 引用\n  > ````\n  > 正文\n  > ````';

    for (const indentedCode of [true, false]) {
      const chunked = createStream(true, indentedCode);
      const whole = createStream(false, indentedCode);
      let prefix = '';

      try {
        for (const character of document) {
          prefix += character;

          expect({ indentedCode, prefix, tree: withoutPositions(chunked.next(prefix)) }).toEqual({
            indentedCode,
            prefix,
            tree: withoutPositions(whole.next(prefix)),
          });
        }

        expect(chunked.next(document).map((node) => node.tagName)).toEqual(['h1', 'p', 'p', 'ul']);
      } finally {
        chunked.destroy();
        whole.destroy();
      }
    }
  },
);

test('matches whole-document HAST for deeply indented fences and lists with indentedCode=false', () => {
  const document =
    'Run:\n\n    ```bash\n    npm i\n\n    npm test\n    ```\n\n    - item\n\n      more\n\nDone 🎉';
  const chunked = createStream(true, false);
  const whole = createStream(false, false);
  let prefix = '';

  try {
    for (const character of document) {
      prefix += character;

      expect({ prefix, tree: withoutPositions(chunked.next(prefix)) }).toEqual({
        prefix,
        tree: withoutPositions(whole.next(prefix)),
      });
    }
  } finally {
    chunked.destroy();
    whole.destroy();
  }
});
