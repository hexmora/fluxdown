import type {
  AnySlotPluggable,
  IReactRenderPluggable,
  ParagraphProps,
  ReactRenderParams,
} from '@fluxdown/react-plugins/base';

import { FluxdownBase } from '@fluxdown/react-base';
import { BaseReactRenderPlugin, BaseSlotPlugin } from '@fluxdown/react-plugins/base';
import { PluginPriority } from '@fluxdown/types';
import { act, cleanup, render } from '@testing-library/react';
import { createRef, Profiler, StrictMode, Suspense } from 'react';
import { renderToString } from 'react-dom/server';

import type { FluxdownRef, IPluginItem } from '../packs/full';

import { Fluxdown } from '../packs/full';
import { createManualTicker, createStepScheduler } from './utils/smooth';

const WARMUPS = 2;
const RUNS = 7;

const STRICT_CYCLES = 10;
const STREAM_CHUNKS = 120;
const SWITCH_COUNT = 60;
const RENDER_CONFIG_SWITCHES = 60;
const HYDRATION_CYCLES = 6;

const bench = process.env.FLUXDOWN_BENCHMARK === '1' ? test : test.skip;

interface ScenarioSample<TExtra extends Record<string, number>> {
  milliseconds: number;
  reactCommits: number;
  coreNotifications: number;
  extra: TExtra;
}

const buildStreamChunks = (count: number): string[] => {
  const chunks: string[] = [];
  let acc = 'Intro with [Fluxdown](https://fluxdown.dev) ';

  for (let i = 0; i < count; i += 1) {
    if (i > 0 && i % 20 === 0) {
      acc += `\n\n## Section ${i / 20}\n\n`;
    }

    acc += `word${i} `;
    chunks.push(acc);
  }

  return chunks;
};

const summarize = <TExtra extends Record<string, number>>(
  scenario: string,
  samples: ScenarioSample<TExtra>[],
) => {
  const timings = samples.map(({ milliseconds }) => milliseconds);
  // oxlint-disable-next-line unicorn/no-array-sort
  timings.sort((a, b) => a - b);

  const first = samples[0];

  return {
    scenario,
    warmups: WARMUPS,
    runs: RUNS,
    reactCommits: first.reactCommits,
    coreNotifications: first.coreNotifications,
    ...first.extra,
    medianMs: Number(timings[Math.floor(RUNS / 2)].toFixed(2)),
    minMs: Number(timings[0].toFixed(2)),
    maxMs: Number(timings[timings.length - 1].toFixed(2)),
    samplesMs: timings.map((value) => Number(value.toFixed(2))),
  };
};

const runSamples = async <TExtra extends Record<string, number>>(
  scenario: string,
  measure: () => Promise<ScenarioSample<TExtra>>,
): Promise<ReturnType<typeof summarize<TExtra>>> => {
  for (let i = 0; i < WARMUPS; i += 1) {
    // oxlint-disable-next-line no-await-in-loop
    await measure();
  }

  const samples: ScenarioSample<TExtra>[] = [];

  for (let i = 0; i < RUNS; i += 1) {
    // oxlint-disable-next-line no-await-in-loop
    samples.push(await measure());
  }

  const summary = summarize(scenario, samples);

  // oxlint-disable-next-line no-console
  console.info(`BENCH_SCENARIO=${JSON.stringify(summary)}`);

  return summary;
};

afterEach(async () => {
  cleanup();
  await act(async () => {});
});

// 1. StrictMode double-mount / unmount (render + slot plugins)
bench('benchmark: 1) StrictMode double-mount and unmount lifecycle', async () => {
  const result = await runSamples('strictModeLifecycle', async () => {
    let reactCommits = 0;
    let coreNotifications = 0;
    let renderCreated = 0;
    let renderDestroyed = 0;
    let slotCreated = 0;
    let slotDestroyed = 0;

    class StrictRender extends BaseReactRenderPlugin {
      static readonly key = 'bench-strict-render';

      constructor() {
        super();
        renderCreated += 1;
      }

      override match() {
        return false;
      }

      override render() {
        return null;
      }

      override destroy() {
        renderDestroyed += 1;
        super.destroy();
      }
    }

    class StrictSlot extends BaseSlotPlugin<'Paragraph'> {
      static readonly key = 'bench-strict-slot';

      readonly type = 'Paragraph' as const;

      readonly Component = ({ Raw, ...props }: ParagraphProps) =>
        Raw ? <Raw {...props} /> : <p>{props.children}</p>;

      constructor() {
        super();
        slotCreated += 1;
      }

      override destroy() {
        slotDestroyed += 1;
        super.destroy();
      }
    }

    const start = performance.now();

    for (let i = 0; i < STRICT_CYCLES; i += 1) {
      const ref = createRef<FluxdownRef>();
      const view = render(
        <StrictMode>
          <Profiler
            id="strict"
            onRender={() => {
              reactCommits += 1;
            }}
          >
            <Fluxdown
              ref={ref}
              plugins={[
                {
                  renders: [StrictRender as unknown as IReactRenderPluggable],
                  slots: [StrictSlot as unknown as AnySlotPluggable],
                },
              ]}
              text={`strict cycle ${i}`}
            />
          </Profiler>
        </StrictMode>,
      );

      const sub = ref.current?.value.subscribe(() => {
        coreNotifications += 1;
      });

      sub?.unsubscribe();
      view.unmount();
      // oxlint-disable-next-line no-await-in-loop
      await act(async () => {});
    }

    const milliseconds = performance.now() - start;

    return {
      milliseconds,
      reactCommits,
      coreNotifications,
      extra: {
        cycles: STRICT_CYCLES,
        renderCreated,
        renderDestroyed,
        renderLeaked: renderCreated - renderDestroyed,
        slotCreated,
        slotDestroyed,
        slotLeaked: slotCreated - slotDestroyed,
      },
    };
  });

  expect(result.cycles).toBe(STRICT_CYCLES);
}, 60_000);

// 2. Streaming incremental updates with inline plugins/style/theme
bench('benchmark: 2) high-frequency incremental streaming with inline props', async () => {
  const chunks = buildStreamChunks(STREAM_CHUNKS);

  const result = await runSamples('streamingIncremental', async () => {
    let reactCommits = 0;
    let coreNotifications = 0;
    let paragraphRenders = 0;
    let slotRenders = 0;

    class StreamParagraph extends BaseReactRenderPlugin {
      static readonly key = 'bench-stream-p';

      override readonly config = { priority: PluginPriority.High };

      override match({ node }: { node: ReactRenderParams['node'] }) {
        return node.type === 'element' && node.tagName === 'p';
      }

      override render({ renderChildren }: ReactRenderParams) {
        paragraphRenders += 1;

        return <p>{renderChildren()}</p>;
      }
    }

    class StreamSlot extends BaseSlotPlugin<'Paragraph'> {
      static readonly key = 'bench-stream-slot';

      readonly type = 'Paragraph' as const;

      readonly Component = ({ Raw, ...props }: ParagraphProps) => {
        slotRenders += 1;

        return Raw ? <Raw {...props} /> : <p>{props.children}</p>;
      };
    }

    const ref = createRef<FluxdownRef>();

    const makeTree = (text: string) => (
      <Profiler
        id="stream"
        onRender={() => {
          reactCommits += 1;
        }}
      >
        <Fluxdown
          ref={ref}
          plugins={[
            {
              renders: [StreamParagraph as unknown as IReactRenderPluggable],
              slots: [StreamSlot as unknown as AnySlotPluggable],
            },
          ]}
          streaming={{ smooth: false, effect: false, repairEnding: true }}
          style={{ maxWidth: 720 }}
          theme={{ tokens: { colors: { fg: '#111' } } }}
          text={text}
        />
      </Profiler>
    );

    const view = render(makeTree(chunks[0] ?? ''));
    const sub = ref.current?.value.subscribe(() => {
      coreNotifications += 1;
    });

    reactCommits = 0;
    coreNotifications = 0;
    paragraphRenders = 0;
    slotRenders = 0;

    const start = performance.now();

    for (let i = 1; i < chunks.length; i += 1) {
      view.rerender(makeTree(chunks[i] ?? ''));
    }

    const milliseconds = performance.now() - start;

    expect(view.container.textContent).toContain(`word${chunks.length - 1}`);

    sub?.unsubscribe();
    view.unmount();
    await act(async () => {});

    return {
      milliseconds,
      reactCommits,
      coreNotifications,
      extra: {
        chunks: STREAM_CHUNKS - 1,
        paragraphRenders,
        slotRenders,
      },
    };
  });

  expect(result.chunks).toBe(STREAM_CHUNKS - 1);
}, 60_000);

// 3. Rapid simultaneous switching of smooth + plugins + text
bench('benchmark: 3) rapid smooth + plugins + text switching', async () => {
  const result = await runSamples('rapidSmoothPluginTextSwitch', async () => {
    let reactCommits = 0;
    let coreNotifications = 0;
    let pluginCreated = 0;
    let pluginDestroyed = 0;

    const ticker = createManualTicker();
    const Scheduler = createStepScheduler(1);

    class SwitchA extends BaseReactRenderPlugin {
      static readonly key = 'bench-switch-a';

      constructor() {
        super();
        pluginCreated += 1;
      }

      override match() {
        return false;
      }

      override render() {
        return null;
      }

      override destroy() {
        pluginDestroyed += 1;
        super.destroy();
      }
    }

    class SwitchB extends BaseReactRenderPlugin {
      static readonly key = 'bench-switch-b';

      constructor() {
        super();
        pluginCreated += 1;
      }

      override match() {
        return false;
      }

      override render() {
        return null;
      }

      override destroy() {
        pluginDestroyed += 1;
        super.destroy();
      }
    }

    const packsA: IPluginItem[] = [{ renders: [SwitchA as unknown as IReactRenderPluggable] }];
    const packsB: IPluginItem[] = [{ renders: [SwitchB as unknown as IReactRenderPluggable] }];
    const ref = createRef<FluxdownRef>();

    const makeTree = (step: number) => {
      const smoothEnabled = step % 2 === 0;

      return (
        <Profiler
          id="switch"
          onRender={() => {
            reactCommits += 1;
          }}
        >
          <Fluxdown
            ref={ref}
            plugins={smoothEnabled ? packsA : packsB}
            streaming={
              smoothEnabled
                ? {
                    smooth: { enabled: true, ticker: ticker.Ticker, scheduler: Scheduler },
                    effect: false,
                  }
                : false
            }
            text={`seed ${step}`}
          />
        </Profiler>
      );
    };

    const view = render(makeTree(0));
    const sub = ref.current?.value.subscribe(() => {
      coreNotifications += 1;
    });

    reactCommits = 0;
    coreNotifications = 0;

    const start = performance.now();

    for (let i = 1; i <= SWITCH_COUNT; i += 1) {
      view.rerender(makeTree(i));
    }

    const milliseconds = performance.now() - start;

    expect(view.container.textContent).toContain(`seed ${SWITCH_COUNT}`);

    sub?.unsubscribe();
    view.unmount();
    await act(async () => {});

    return {
      milliseconds,
      reactCommits,
      coreNotifications,
      extra: {
        switches: SWITCH_COUNT,
        tickerCreated: ticker.instances.length,
        tickerDestroyed: ticker.instances.reduce((sum, item) => sum + item.destroyCalls, 0),
        pluginCreated,
        pluginDestroyed,
      },
    };
  });

  expect(result.switches).toBe(SWITCH_COUNT);
}, 60_000);

// 4. Rapid renderConfig (getProps) switching — plugin genuinely invokes getProps()
bench('benchmark: 4) rapid renderConfig (getProps) switching with active property conversion', async () => {
  const multiBlockText = Array.from(
    { length: 12 },
    (_, idx) => `Paragraph ${idx} with [link-${idx}](https://example.com/${idx})`,
  ).join('\n\n');

  const result = await runSamples('renderConfigSwitch', async () => {
    let reactCommits = 0;
    let coreNotifications = 0;
    let blockRenders = 0;
    let getPropsCalls = 0;

    class ConvertingLinkPlugin extends BaseReactRenderPlugin {
      static readonly key = 'bench-converting-link';

      override match() {
        return true;
      }

      override render({ getProps, node, renderChildren }: ReactRenderParams) {
        if (node.type === 'text') {
          return node.value;
        }

        if (node.type === 'element' && node.tagName === 'a') {
          const props = getProps();

          return (
            <a data-step={String(props['data-step'] ?? '')} href={String(props.href ?? '')}>
              {renderChildren()}
            </a>
          );
        }

        if (node.type === 'element' && node.tagName === 'p') {
          blockRenders += 1;

          return <p>{renderChildren()}</p>;
        }

        return renderChildren();
      }
    }

    const plugins = [{ renders: [ConvertingLinkPlugin as unknown as IReactRenderPluggable] }];
    const ref = createRef<FluxdownRef>();

    const makeTree = (step: number) => (
      <Profiler
        id="render-config"
        onRender={() => {
          reactCommits += 1;
        }}
      >
        <FluxdownBase
          ref={ref}
          getProps={
            step % 3 === 0
              ? null
              : (node) => {
                  getPropsCalls += 1;

                  return { ...node?.properties, 'data-step': step };
                }
          }
          plugins={plugins}
          text={multiBlockText}
        />
      </Profiler>
    );

    const view = render(makeTree(1));
    const sub = ref.current?.value.subscribe(() => {
      coreNotifications += 1;
    });

    reactCommits = 0;
    coreNotifications = 0;
    blockRenders = 0;
    getPropsCalls = 0;

    const start = performance.now();

    for (let i = 2; i <= RENDER_CONFIG_SWITCHES + 1; i += 1) {
      view.rerender(makeTree(i));
    }

    const milliseconds = performance.now() - start;

    // Verify getProps() actually ran during property conversion.
    expect(getPropsCalls).toBeGreaterThan(0);

    sub?.unsubscribe();
    view.unmount();
    await act(async () => {});

    return {
      milliseconds,
      reactCommits,
      coreNotifications,
      extra: {
        switches: RENDER_CONFIG_SWITCHES,
        blockRenders,
        getPropsCalls,
      },
    };
  });

  expect(result.switches).toBe(RENDER_CONFIG_SWITCHES);
}, 60_000);

// 5. Hydration (StrictMode reuse + aborted hydration before first commit)
bench('benchmark: 5) hydration reuse and aborted hydration before first commit', async () => {
  const result = await runSamples('hydrationAbort', async () => {
    let reactCommits = 0;
    let coreNotifications = 0;
    let hydrateDomReused = 0;
    let hydrateRenderCreated = 0;
    let hydrateRenderDestroyed = 0;
    let hydrateSlotCreated = 0;
    let hydrateSlotDestroyed = 0;
    let abortRenderCreated = 0;
    let abortSlotCreated = 0;

    class HydrateRender extends BaseReactRenderPlugin {
      static readonly key = 'bench-hydrate-render';

      constructor() {
        super();
        hydrateRenderCreated += 1;
      }

      override match() {
        return false;
      }

      override render() {
        return null;
      }

      override destroy() {
        hydrateRenderDestroyed += 1;
        super.destroy();
      }
    }

    class HydrateSlot extends BaseSlotPlugin<'Paragraph'> {
      static readonly key = 'bench-hydrate-slot';

      readonly type = 'Paragraph' as const;

      readonly Component = ({ Raw, ...props }: ParagraphProps) =>
        Raw ? <Raw {...props} /> : <p>{props.children}</p>;

      constructor() {
        super();
        hydrateSlotCreated += 1;
      }

      override destroy() {
        hydrateSlotDestroyed += 1;
        super.destroy();
      }
    }

    class AbortRender extends BaseReactRenderPlugin {
      static readonly key = 'bench-abort-render';

      constructor() {
        super();
        abortRenderCreated += 1;
      }

      override match() {
        return false;
      }

      override render() {
        return null;
      }
    }

    class AbortSlot extends BaseSlotPlugin<'Paragraph'> {
      static readonly key = 'bench-abort-slot';

      readonly type = 'Paragraph' as const;

      readonly Component = ({ Raw, ...props }: ParagraphProps) =>
        Raw ? <Raw {...props} /> : <p>{props.children}</p>;

      constructor() {
        super();
        abortSlotCreated += 1;
      }
    }

    const pending = new Promise<never>(() => {});

    function Gate({ blocked }: { blocked: boolean }) {
      if (blocked) {
        throw pending;
      }

      return null;
    }

    const start = performance.now();

    for (let i = 0; i < HYDRATION_CYCLES; i += 1) {
      // 5a) Normal StrictMode hydration
      const container = document.createElement('div');
      const plugins = {
        renders: [HydrateRender as unknown as IReactRenderPluggable],
        slots: [HydrateSlot as unknown as AnySlotPluggable],
      };
      const ssrMarkup = renderToString(<Fluxdown plugins={plugins} text={`server ${i}`} />);
      // Exclude SSR server construction from client hydrate counts.
      hydrateRenderCreated -= 1;
      hydrateSlotCreated -= 1;
      container.innerHTML = ssrMarkup;

      const originalP = container.querySelector('p');
      const ref = createRef<FluxdownRef>();

      const view = render(
        <StrictMode>
          <Profiler
            id="hydrate"
            onRender={() => {
              reactCommits += 1;
            }}
          >
            <Fluxdown ref={ref} plugins={plugins} text={`server ${i}`} />
          </Profiler>
        </StrictMode>,
        { container, hydrate: true },
      );

      if (container.querySelector('p') === originalP) {
        hydrateDomReused += 1;
      }

      const sub = ref.current?.value.subscribe(() => {
        coreNotifications += 1;
      });

      view.rerender(
        <StrictMode>
          <Profiler
            id="hydrate"
            onRender={() => {
              reactCommits += 1;
            }}
          >
            <Fluxdown ref={ref} plugins={plugins} text={`server ${i} streamed`} />
          </Profiler>
        </StrictMode>,
      );

      sub?.unsubscribe();
      view.unmount();
      // oxlint-disable-next-line no-await-in-loop
      await act(async () => {});

      // 5b) Aborted hydration before first commit
      const abortContainer = document.createElement('div');
      const abortTree = (blocked: boolean) => (
        <Suspense fallback="pending">
          <Fluxdown
            plugins={
              blocked
                ? {
                    renders: [AbortRender as unknown as IReactRenderPluggable],
                    slots: [AbortSlot as unknown as AnySlotPluggable],
                  }
                : undefined
            }
            text={`abort ${i}`}
          />
          <Gate blocked={blocked} />
        </Suspense>
      );

      abortContainer.innerHTML = renderToString(abortTree(false));
      const abortView = render(abortTree(true), { container: abortContainer, hydrate: true });
      // oxlint-disable-next-line no-await-in-loop
      await act(async () => {});
      abortView.unmount();
      // oxlint-disable-next-line no-await-in-loop
      await act(async () => {});
    }

    const milliseconds = performance.now() - start;

    return {
      milliseconds,
      reactCommits,
      coreNotifications,
      extra: {
        cycles: HYDRATION_CYCLES,
        hydrateDomReused,
        hydrateRenderCreated,
        hydrateRenderDestroyed,
        hydrateSlotCreated,
        hydrateSlotDestroyed,
        abortRenderCreated,
        abortSlotCreated,
      },
    };
  });

  expect(result.cycles).toBe(HYDRATION_CYCLES);
}, 60_000);
