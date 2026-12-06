import type { IBlockState, PluggableConfigs, PluginSet } from '@fluxdown/types';
import type { ElementContent, Parent, RootContent } from 'hast';

import { Smooth } from '@fluxdown/core-plugins/plugins/mapper/smooth';
import { PluginPriority } from '@fluxdown/types';
import { assert } from '@fluxdown/utils';
import { first, last, reverse, take } from 'lodash-es';
import {
  D,
  type IReadableClosure,
  MutableState,
  once,
  ReactiveState,
  render,
  S,
  useClearable,
  useMap,
} from 'stative';

import type { HastRoot } from '../../../typings';
import type { MapperInputs, MapperPluggable } from '../../base';

import { Core } from '..';
import { FakeSmoothDriver, StepSmoothInterpolator } from '../../../__tests__/utils/smooth';
import { BaseRenderer } from '../../../externals';

type Block = IBlockState<HastRoot>;

class BlockRenderer extends BaseRenderer<HastRoot, ElementContent, Parent, Block> {
  protected renderItem(block: Block) {
    return block;
  }
}

class ManualDriver extends FakeSmoothDriver {
  static instances: ManualDriver[] = [];

  constructor() {
    super();

    ManualDriver.instances.push(this);
  }
}

const Reverse = once(function Reverse({ source }: MapperInputs): IReadableClosure<Block[]> {
  return useMap(source, (blocks) => reverse([...blocks]));
});

const TakeFirst = once(function TakeFirst({ source }: MapperInputs): IReadableClosure<Block[]> {
  return useMap(source, (blocks) => take(blocks, 1));
});

const build = {
  repair: false,
  repairEnding: false,
  footnote: false,
  tex: false,
  indentedCode: false,
  setextHeading: false,
  chunk: true,
};

const enabled: MapperPluggable = [
  Smooth,
  {
    enabled: true,
    driver: ManualDriver,
    interpolation: StepSmoothInterpolator,
  },
];

const closures = new Set<IReadableClosure<Block[]>>();

const collectText = (node: HastRoot | RootContent): string => {
  return node.type === 'text'
    ? node.value
    : 'children' in node
      ? node.children.map(collectText).join('')
      : '';
};

const setup = (
  initialText: string,
  initialMappers: PluginSet<MapperPluggable, PluggableConfigs<MapperConfigs>>,
) => {
  const text = MutableState.of(initialText);

  const mappers = MutableState.of(initialMappers);

  const core = render(
    S([
      Core<Block>,
      {
        Renderer: D(BlockRenderer),
        text,
        mappers,
        build,
        patches: [],
        renders: [],
      },
    ]),
  );

  closures.add(core);

  const read = () => core.value.value.map((block) => collectText(block.value.value));

  const tick = (timestamp: number) => {
    const driver = last(ManualDriver.instances);

    assert(driver);

    driver.tick(timestamp);
  };

  return { core, read, mappers, text, tick };
};

beforeEach(() => {
  ManualDriver.instances = [];

  StepSmoothInterpolator.instances = [];
});

afterEach(() => {
  closures.forEach((closure) => closure.destroy());

  closures.clear();
});

describe('Core mapper pipeline', () => {
  test('replaces the default Smooth configuration with an explicit tuple', () => {
    const view = setup('start', [
      [
        Smooth,
        {
          enabled: false,
          driver: ManualDriver,
          interpolation: StepSmoothInterpolator,
        },
      ],
    ]);

    expect(view.read()).toEqual(['start']);

    view.text.next('complete immediately');

    expect(view.read()).toEqual(['complete immediately']);

    expect(ManualDriver.instances).toHaveLength(0);
  });

  test('configures default Smooth with empty mapper extras and preserves its progress', () => {
    const configs: PluggableConfigs<MapperConfigs> = {
      smooth: {
        enabled: render(true),
        driver: render(ReactiveState.of(ManualDriver)),
        interpolation: render(ReactiveState.of(StepSmoothInterpolator)),
      },
    };

    const view = setup('', [[], configs]);

    expect(view.read()).toEqual([]);

    view.text.next('abc');

    expect(view.read()).toEqual(['']);

    view.tick(16);

    expect(view.read()).toEqual(['a']);

    const driver = last(ManualDriver.instances);

    view.mappers.next([[Reverse], configs]);

    view.mappers.next([[], configs]);

    expect(ManualDriver.instances).toEqual([driver]);

    view.tick(32);

    expect(view.read()).toEqual(['ab']);
  });

  test('passes progressive Smooth output to subsequent mappers', () => {
    const view = setup('first\n\nsecond', [enabled, Reverse]);

    expect(view.read()).toEqual(['second', 'first']);

    view.text.next('first\n\nsecond!');

    expect(view.read()).toEqual(['second', 'first']);

    view.tick(16);

    expect(view.read()).toEqual(['second!', 'first']);
  });

  test('preserves equivalent configurations and replaces changed mapper options', () => {
    const construct = jest.fn();

    const Take = once(({ source, count }: MapperInputs & { count: IReadableClosure<number> }) => {
      construct(count);

      return useMap([source, count], ([blocks, limit]) => take(blocks, limit));
    });

    const view = setup('first\n\nsecond\n\nthird', [
      [Take, { count: 1 }],
      Reverse,
      [Take, { count: 2 }],
    ]);

    expect(view.read()).toEqual(['second', 'first']);

    expect(construct).toHaveBeenCalledTimes(1);
    expect(construct.mock.calls[0]?.[0].value.value).toBe(2);

    view.mappers.next([[Take, { count: 2 }], Reverse]);

    expect(view.read()).toEqual(['second', 'first']);

    expect(construct).toHaveBeenCalledTimes(1);

    view.mappers.next([[Take, { count: 1 }], Reverse]);

    expect(view.read()).toEqual(['first']);

    expect(construct).toHaveBeenCalledTimes(1);
  });

  test('orders mapper tuples by priority and follows list and source updates', () => {
    const view = setup('first\n\nsecond\n\nthird', [Reverse]);

    expect(view.read()).toEqual(['third', 'second', 'first']);

    view.mappers.next([[TakeFirst, { priority: PluginPriority.High }], Reverse]);

    expect(view.read()).toEqual(['first']);

    view.mappers.next([TakeFirst, [Reverse, { priority: PluginPriority.High }]]);

    expect(view.read()).toEqual(['third']);

    view.mappers.next([]);

    expect(view.read()).toEqual(['first', 'second', 'third']);

    view.text.next('replacement\n\nlast');

    expect(view.read()).toEqual(['replacement', 'last']);
  });

  test('preserves the compiler and Smooth progress when appending mappers and releases removed stages', () => {
    const destroyed = jest.fn();

    const sources: IReadableClosure<Block[]>[] = [];

    const Observe = once(function Observe({ source }: MapperInputs): IReadableClosure<Block[]> {
      sources.push(source);

      useClearable(destroyed);

      return source;
    });

    const observe: MapperPluggable = [Observe, { priority: PluginPriority.High }];

    const view = setup('', [enabled, observe]);

    expect(view.read()).toEqual([]);

    const compiler = first(sources)!;

    view.text.next('abc');

    const compilerBlock = first(compiler.value.value);

    view.tick(16);

    expect(view.read()).toEqual(['a']);

    const driver = last(ManualDriver.instances)!;

    view.mappers.next([enabled, observe, Reverse]);

    expect(view.read()).toEqual(['a']);

    expect(sources).toEqual([compiler]);

    expect(first(compiler.value.value)).toBe(compilerBlock);

    expect(ManualDriver.instances).toEqual([driver]);

    expect(driver.destroyCalls).toBe(0);

    expect(destroyed).not.toHaveBeenCalled();

    view.tick(32);

    expect(view.read()).toEqual(['ab']);

    view.mappers.next([
      [
        Smooth,
        {
          enabled: false,
          driver: ManualDriver,
          interpolation: StepSmoothInterpolator,
        },
      ],
    ]);

    expect(view.read()).toEqual(['abc']);

    expect(first(compiler.value.value)).toBe(compilerBlock);

    expect(driver.destroyCalls).toBe(1);

    expect(destroyed).toHaveBeenCalledTimes(1);

    view.core.destroy();

    view.core.destroy();

    expect(driver.destroyCalls).toBe(1);

    expect(destroyed).toHaveBeenCalledTimes(1);

    expect(view.text.closed).toBe(false);

    expect(view.mappers.closed).toBe(false);

    view.text.next('still usable');

    view.mappers.next([Reverse]);

    expect(view.text.value).toBe('still usable');

    expect(view.mappers.value).toEqual([Reverse]);
  });
});
