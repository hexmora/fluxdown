import type { ReactRenderParams } from '@fluxdown/react-plugins/base';

import { BaseReactRenderPlugin } from '@fluxdown/react-plugins/base';
import { act, render } from '@testing-library/react';
import { createRef } from 'react';

import type { FluxdownRef } from '../packs/full';

import { Fluxdown } from '../packs/full';

const chunks = 160;
const runs = 7;
const streaming = { smooth: false, effect: false };

const measure = async (switchPlugins: boolean) => {
  let renders = 0;
  let notifications = 0;

  class CountParagraphs extends BaseReactRenderPlugin {
    static readonly key = 'benchmark-count-paragraphs';

    match({ node }: Pick<ReactRenderParams, 'node'>) {
      return node.type === 'element' && node.tagName === 'p';
    }

    render({ renderChildren }: ReactRenderParams) {
      renders += 1;

      return <p>{renderChildren()}</p>;
    }
  }

  class Inert extends BaseReactRenderPlugin {
    static readonly key = 'benchmark-inert';

    match() {
      return false;
    }

    render() {
      return null;
    }
  }

  const plugins = [{ renders: [CountParagraphs] }];
  const alternatePlugins = [{ renders: [CountParagraphs, Inert] }];
  const text = (index: number) =>
    `stable\n\nstream ${'x'.repeat(index)}!${switchPlugins && index % 2 === 1 ? '\n\nextra paragraph' : ''}`;
  const ref = createRef<FluxdownRef>();
  const tree = (index: number) => (
    <Fluxdown
      plugins={switchPlugins && index % 2 === 1 ? alternatePlugins : plugins}
      ref={ref}
      streaming={streaming}
      text={text(index)}
    />
  );

  const view = render(tree(0));
  const subscription = ref.current?.value.subscribe(() => {
    notifications += 1;
  });

  expect(subscription).toBeDefined();
  renders = 0;
  notifications = 0;

  const start = performance.now();

  for (let index = 1; index <= chunks; index += 1) {
    view.rerender(tree(index));
  }

  const milliseconds = performance.now() - start;

  expect(view.container.textContent).toBe(`stablestream ${'x'.repeat(chunks)}!`);

  subscription?.unsubscribe();
  view.unmount();
  await act(async () => {});

  return { renders, notifications, milliseconds };
};

const bench = process.env.FLUXDOWN_BENCHMARK === '1' ? test : test.skip;

bench.each([false, true])(
  'benchmarks 160 streaming updates (switch plugins: %s)',
  async (switchPlugins) => {
    await measure(switchPlugins);
    await measure(switchPlugins);

    const samples = [];

    for (let run = 0; run < runs; run += 1) {
      // Run each sample in isolation on the same DOM and JS thread.
      // oxlint-disable-next-line no-await-in-loop
      samples.push(await measure(switchPlugins));
    }

    const timings = samples.map(({ milliseconds }) => milliseconds);
    // oxlint-disable-next-line unicorn/no-array-sort
    timings.sort((a, b) => a - b);
    const counts = samples.map(({ renders, notifications }) => ({ renders, notifications }));

    expect(
      counts.every(
        ({ renders, notifications }) =>
          renders === counts[0].renders && notifications === counts[0].notifications,
      ),
    ).toBe(true);

    // oxlint-disable-next-line no-console
    console.info(
      JSON.stringify({
        switchPlugins,
        chunks,
        runs,
        ...counts[0],
        medianMs: Number(timings[Math.floor(runs / 2)].toFixed(2)),
        samplesMs: timings.map((time) => Number(time.toFixed(2))),
      }),
    );
  },
  30_000,
);
