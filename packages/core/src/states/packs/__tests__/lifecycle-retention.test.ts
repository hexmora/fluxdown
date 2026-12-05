import type { IBlockState } from '@fluxdown/types';
import type { ElementContent, Parent } from 'hast';

import { D, MutableState, render, S } from 'stative';

import type { HastRoot } from '../../../typings';
import type { BlockCompilerConfig } from '../../hast';

import { Core, type IPatchItem } from '..';
import { countStateObservers } from '../../../../../../scripts/testing/state';
import { BaseRenderer } from '../../../externals';

class IdentityRenderer extends BaseRenderer<
  HastRoot,
  ElementContent,
  Parent,
  IBlockState<HastRoot>
> {
  protected renderItem(item: IBlockState<HastRoot>) {
    return item;
  }
}

const BASE_CONFIG: BlockCompilerConfig = {
  repair: true,
  repairEnding: true,
  footnote: false,
  tex: true,
  indentedCode: true,
  setextHeading: true,
  chunk: true,
};

describe('Core lifecycle retention and cleanup', () => {
  test('reads a closed prefix snapshot from an initialized destroyed block without resubscribing', () => {
    const text = MutableState.of('hello world');
    const build = MutableState.of(BASE_CONFIG);
    const core = render(
      S([
        Core<IBlockState<HastRoot>>,
        {
          Renderer: D(IdentityRenderer),
          text,
          build,
          patches: [],
          renders: [],
        },
      ]),
    );
    const fork = core.value.value[0].fork();
    expect(fork.value.value.type).toBe('root');
    fork.destroy();
    const observers = countStateObservers(text);

    expect(fork.prevPrefixLength?.value).toBe(Infinity);
    expect(fork.prevPrefixLength?.closed).toBe(true);
    expect(countStateObservers(text)).toBe(observers);
    core.destroy();
    expect(countStateObservers(text)).toBe(0);
  });

  test('leaves zero observers across repeated mount/stream/patch/unmount rounds', () => {
    const text = MutableState.of('');
    const patches = MutableState.of<IPatchItem<IBlockState<HastRoot>>[]>([]);
    const build = MutableState.of(BASE_CONFIG);
    const renders = MutableState.of([]);
    const mappers = MutableState.of([]);

    for (let round = 0; round < 50; round++) {
      const core = render(
        S([
          Core<IBlockState<HastRoot>>,
          {
            Renderer: D(IdentityRenderer),
            text,
            patches,
            build,
            renders,
            mappers,
          },
        ]),
      );

      const sub = core.value.subscribe(() => {});

      text.next(`# Heading ${round}\n\nParagraph **bold**`);
      text.next(`# Heading ${round}\n\nParagraph **bold**\n\nMath $x+${round}$`);
      patches.next([
        {
          key: `p-${round}`,
          range: [0, 4],
          render: () => {
            throw new Error('Not rendered in test');
          },
        },
      ]);
      patches.next([]);
      text.next('');

      sub.unsubscribe();
      core.destroy();
      core.destroy();
    }

    expect(countStateObservers(text)).toBe(0);
    expect(countStateObservers(patches)).toBe(0);
    expect(countStateObservers(build)).toBe(0);
    expect(countStateObservers(renders)).toBe(0);
    expect(countStateObservers(mappers)).toBe(0);

    text.destroy();
    patches.destroy();
    build.destroy();
    renders.destroy();
    mappers.destroy();
  });

  test('cleanly tears down long-lived Core after streaming and clearing multiple rounds', () => {
    const text = MutableState.of('');
    const patches = MutableState.of<IPatchItem<IBlockState<HastRoot>>[]>([]);
    const build = MutableState.of(BASE_CONFIG);
    const renders = MutableState.of([]);

    const core = render(
      S([
        Core<IBlockState<HastRoot>>,
        {
          Renderer: D(IdentityRenderer),
          text,
          patches,
          build,
          renders,
        },
      ]),
    );

    const sub = core.value.subscribe(() => {});

    for (let round = 0; round < 100; round++) {
      text.next(`a${round}\n\nb${round}\n\nc${round}\n\nd${round}`);
      text.next('');
    }

    expect(core.value.value).toEqual([]);

    sub.unsubscribe();
    core.destroy();
    core.destroy();

    expect(countStateObservers(text)).toBe(0);
    expect(countStateObservers(patches)).toBe(0);
    expect(countStateObservers(build)).toBe(0);
    expect(countStateObservers(renders)).toBe(0);

    text.destroy();
    patches.destroy();
    build.destroy();
    renders.destroy();
  });
});
