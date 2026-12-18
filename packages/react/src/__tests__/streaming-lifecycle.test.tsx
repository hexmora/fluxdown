import type {
  IReactRenderPluggable,
  ParagraphProps,
  ReactRenderParams,
} from '@fluxdown/react-plugins/base';

import { BaseReactRenderPlugin, BaseSlotPlugin } from '@fluxdown/react-plugins/base';
import { PluginPriority } from '@fluxdown/types';
import { act, render, renderHook } from '@testing-library/react';
import * as React from 'react';
import {
  createRef,
  Profiler,
  startTransition,
  StrictMode,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { renderToString } from 'react-dom/server';

import type { FluxdownRef, IPluginItem } from '../packs/full';

import { useMergePlugins } from '../hooks';
import { Fluxdown } from '../packs/full';
import { createManualTicker, createStepScheduler } from './utils/smooth';

const ActivityComponent = (
  React as unknown as {
    Activity?: React.ComponentType<{
      mode: 'visible' | 'hidden';
      children?: React.ReactNode;
    }>;
  }
).Activity;

test('owns each render and slot plugin instance across StrictMode mount and final cleanup', async () => {
  const renderInstances = new Set<object>();
  const slotInstances = new Set<object>();
  const renderDestroyed = jest.fn();
  const slotDestroyed = jest.fn();

  class TrackedRender extends BaseReactRenderPlugin {
    static readonly key = 'strict-tracked-render';

    constructor() {
      super();

      renderInstances.add(this);
    }

    match() {
      return false;
    }

    render() {
      return null;
    }

    override destroy() {
      renderDestroyed(this);

      super.destroy();
    }
  }

  class TrackedSlot extends BaseSlotPlugin<'Paragraph'> {
    static readonly key = 'strict-tracked-slot';

    readonly type = 'Paragraph';
    readonly Component = ({ children }: ParagraphProps) => <p>{children}</p>;

    constructor() {
      super();

      slotInstances.add(this);
    }

    override destroy() {
      slotDestroyed(this);

      super.destroy();
    }
  }

  const ref = createRef<FluxdownRef>();
  const plugins = { renders: [TrackedRender], slots: [TrackedSlot] };
  const view = render(
    <StrictMode>
      <Fluxdown plugins={plugins} ref={ref} text="ready" />
    </StrictMode>,
  );

  expect(view.container.textContent).toBe('ready');
  const core = ref.current;
  expect(core?.value.closed).toBe(false);

  view.unmount();
  await act(async () => {});

  expect(core?.value.closed).toBe(true);
  expect(renderInstances.size).toBe(1);
  expect(slotInstances.size).toBe(1);
  expect(renderDestroyed.mock.calls.map(([instance]) => instance)).toHaveLength(1);
  expect(new Set(renderDestroyed.mock.calls.map(([instance]) => instance))).toEqual(
    renderInstances,
  );
  expect(slotDestroyed.mock.calls.map(([instance]) => instance)).toHaveLength(1);
  expect(new Set(slotDestroyed.mock.calls.map(([instance]) => instance))).toEqual(slotInstances);
});

test('keeps pending transitions from publishing abandoned plugin, stream, or smooth inputs', async () => {
  const first = createManualTicker();
  const abandoned = createManualTicker();
  const final = createManualTicker();
  const scheduler = createStepScheduler(1);
  const suspended = new Promise<never>(() => {});
  const abortedRender = jest.fn();
  const options = [first.Ticker, abandoned.Ticker, final.Ticker];

  class AbandonedRender extends BaseReactRenderPlugin {
    static readonly key = 'abandoned-render-plugin';

    constructor() {
      super();

      abortedRender();
    }

    match() {
      return false;
    }

    render() {
      return null;
    }
  }

  const ref = createRef<FluxdownRef>();
  const text = ['base next', 'abandoned work', 'base final'];
  const attempted = jest.fn();
  let change: (index: number) => void = jest.fn();

  function Gate({ index }: { index: number }) {
    if (index === 1) {
      attempted();

      throw suspended;
    }

    return null;
  }

  function Harness() {
    const [index, setIndex] = useState(-1);
    change = setIndex;

    return (
      <Suspense fallback="loading">
        <Fluxdown
          plugins={index === 1 ? { renders: [AbandonedRender] } : undefined}
          ref={ref}
          streaming={{
            smooth: { enabled: true, ticker: options[Math.max(0, index)], scheduler },
            effect: false,
          }}
          text={text[index] ?? 'base'}
        />
        <Gate index={index} />
      </Suspense>
    );
  }

  const view = render(<Harness />);

  act(() => change(0));
  expect(first.current().running).toBe(true);

  act(() => {
    startTransition(() => change(1));
  });

  expect(attempted).toHaveBeenCalled();
  expect(abortedRender).not.toHaveBeenCalled();
  expect(abandoned.instances).toHaveLength(0);
  expect(first.current().destroyCalls).toBe(0);
  expect(view.container.textContent).toBe('base');

  act(() => change(2));
  await act(async () => {
    first.current().tick(1);
    final.current().tick(2);
  });

  expect(first.current().destroyCalls).toBe(1);
  expect(view.container.textContent).toBe('base ');

  for (let time = 3; time <= text[2].length + 1; time += 1) {
    act(() => final.current().tick(time));
  }

  expect(view.container.textContent).toBe(text[2]);

  view.unmount();
  await act(async () => {});

  expect(final.current().destroyCalls).toBe(1);
});

test('renders only the growing block for separately committed chunks', () => {
  const rendered = jest.fn();

  class TrackParagraphs extends BaseReactRenderPlugin {
    static readonly key = 'track-streamed-paragraphs';

    match({ node }: Pick<ReactRenderParams, 'node'>) {
      return node.type === 'element' && node.tagName === 'p';
    }

    render({ renderChildren }: ReactRenderParams) {
      rendered();

      return <p>{renderChildren()}</p>;
    }
  }

  const plugins = { renders: [TrackParagraphs] };
  const ref = createRef<FluxdownRef>();
  const tree = (tail: string) => (
    <Fluxdown plugins={plugins} ref={ref} text={`stable\n\n${tail}`} />
  );
  const view = render(tree('stream'));
  const notifications = jest.fn();
  const subscription = ref.current?.value.subscribe(notifications);
  const stable = view.container.querySelector('p');
  const chunks = 80;

  rendered.mockClear();
  notifications.mockClear();

  for (let index = 1; index <= chunks; index += 1) {
    view.rerender(tree(`stream${'x'.repeat(index)}`));
  }

  expect(view.container.textContent).toBe(`stablestream${'x'.repeat(chunks)}`);
  expect(view.container.querySelector('p')).toBe(stable);
  expect(rendered.mock.calls.length).toBeLessThanOrEqual(chunks);
  expect(notifications.mock.calls.length).toBeLessThanOrEqual(1);

  subscription?.unsubscribe();
});

test('releases retired plugins and tickers and ignores stale frames during rapid switches', async () => {
  const tickers = Array.from({ length: 8 }, () => createManualTicker());
  const scheduler = createStepScheduler(1);
  const activePlugins = new Set<object>();
  const created = jest.fn();
  const destroyed = jest.fn();

  class SwitchingRender extends BaseReactRenderPlugin {
    static readonly key = 'switching-render-plugin';

    constructor() {
      super();

      activePlugins.add(this);
      created(this);
    }

    match() {
      return false;
    }

    render() {
      return null;
    }

    override destroy() {
      activePlugins.delete(this);
      destroyed(this);

      super.destroy();
    }
  }

  const tree = (index: number, text: string) => (
    <StrictMode>
      <Fluxdown
        plugins={index % 2 === 1 ? { renders: [SwitchingRender] } : undefined}
        streaming={{
          smooth: { enabled: true, ticker: tickers[index].Ticker, scheduler },
          effect: false,
        }}
        text={text}
      />
    </StrictMode>
  );

  const view = render(tree(0, 'stream'));
  const finalText = 'stream that keeps receiving chunks';
  view.rerender(tree(0, finalText));

  for (let index = 1; index < tickers.length; index += 1) {
    const retired = tickers[index - 1].current();

    view.rerender(tree(index, finalText));

    expect(retired.destroyCalls).toBe(1);
    expect(retired.running).toBe(false);
    expect(activePlugins.size).toBe(index % 2);

    act(() => retired.tick(index));

    expect(view.container.textContent).toBe('stream');
  }

  const current = tickers[tickers.length - 1].current();
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

  try {
    act(() => current.tick(tickers.length));

    expect(view.container.textContent).toBe('stream ');

    view.unmount();

    await act(async () => {});
    await act(async () => current.tick(tickers.length + 1));

    expect(
      tickers.flatMap(({ instances }) => instances.map(({ destroyCalls }) => destroyCalls)),
    ).toEqual(Array.from({ length: tickers.length }, () => 1));
    expect(activePlugins.size).toBe(0);
    expect(created).toHaveBeenCalledTimes(tickers.length / 2);
    expect(destroyed.mock.calls).toEqual(created.mock.calls);
    expect(consoleError).not.toHaveBeenCalled();
  } finally {
    consoleError.mockRestore();
  }
});

test('hydrates in StrictMode and streams into the same core and DOM node', async () => {
  const container = document.createElement('div');
  const ref = createRef<FluxdownRef>();
  const tree = (text: string) => (
    <StrictMode>
      <Fluxdown ref={ref} text={text} />
    </StrictMode>
  );
  container.innerHTML = renderToString(tree('server'));
  const paragraph = container.querySelector('p');
  const onRecoverableError = jest.fn();

  const view = render(tree('server'), { container, hydrate: true, onRecoverableError });
  const core = ref.current;

  expect(core).not.toBeNull();
  expect(container.querySelector('p')).toBe(paragraph);

  view.rerender(tree('server and stream'));

  expect(container.textContent).toBe('server and stream');
  expect(container.querySelector('p')).toBe(paragraph);
  expect(ref.current).toBe(core);
  expect(onRecoverableError).not.toHaveBeenCalled();

  view.unmount();
  await act(async () => {});

  expect(core?.value.closed).toBe(true);
});

test('hydrates render and slot plugins in StrictMode, reuses DOM, and registers GC fallback on aborted hydration', async () => {
  const renderInstances = new Set<object>();
  const slotInstances = new Set<object>();
  const renderDestroyed = jest.fn();
  const slotDestroyed = jest.fn();

  class HydrateRender extends BaseReactRenderPlugin {
    static readonly key = 'hydrate-tracked-render';

    constructor() {
      super();
      renderInstances.add(this);
    }

    match() {
      return false;
    }

    render() {
      return null;
    }

    override destroy() {
      renderDestroyed(this);
      super.destroy();
    }
  }

  class HydrateSlot extends BaseSlotPlugin<'Paragraph'> {
    static readonly key = 'hydrate-tracked-slot';

    readonly type = 'Paragraph';

    readonly Component = ({ Raw, ...props }: ParagraphProps) =>
      Raw ? <Raw {...props} /> : <p>{props.children}</p>;

    constructor() {
      super();
      slotInstances.add(this);
    }

    override destroy() {
      slotDestroyed(this);
      super.destroy();
    }
  }

  // Part 1: Normal StrictMode hydration with both render & slot plugins reuses original DOM node.
  const container = document.createElement('div');
  const plugins = { renders: [HydrateRender], slots: [HydrateSlot] };
  const ssrTree = <Fluxdown plugins={plugins} text="hydrated" />;
  container.innerHTML = renderToString(ssrTree);
  renderInstances.clear();
  slotInstances.clear();

  const originalParagraph = container.querySelector('p');
  const onRecoverableError = jest.fn();

  const view = render(
    <StrictMode>
      <Fluxdown plugins={plugins} text="hydrated" />
    </StrictMode>,
    { container, hydrate: true, onRecoverableError },
  );

  expect(container.querySelector('p')).toBe(originalParagraph);
  expect(onRecoverableError).not.toHaveBeenCalled();

  view.unmount();
  await act(async () => {});

  expect(renderInstances.size).toBe(1);
  expect(slotInstances.size).toBe(1);
  expect(renderDestroyed).toHaveBeenCalledTimes(1);
  expect(slotDestroyed).toHaveBeenCalledTimes(1);

  // Part 2: Hydration aborted before first commit (sibling suspends).
  // React has no render-abort hook; verify FinalizationRegistry fallback is registered
  // and neither render nor slot plugins throw on boundary unmount.
  const abortRenderInstances = new Set<object>();
  const abortSlotInstances = new Set<object>();
  const abortRenderDestroyed = jest.fn();
  const abortSlotDestroyed = jest.fn();

  class AbortHydrateRender extends BaseReactRenderPlugin {
    static readonly key = 'hydrate-abort-render';

    constructor() {
      super();
      abortRenderInstances.add(this);
    }

    match() {
      return false;
    }

    render() {
      return null;
    }

    override destroy() {
      abortRenderDestroyed(this);
      super.destroy();
    }
  }

  class AbortHydrateSlot extends BaseSlotPlugin<'Paragraph'> {
    static readonly key = 'hydrate-abort-slot';

    readonly type = 'Paragraph';

    readonly Component = ({ Raw, ...props }: ParagraphProps) =>
      Raw ? <Raw {...props} /> : <p>{props.children}</p>;

    constructor() {
      super();
      abortSlotInstances.add(this);
    }

    override destroy() {
      abortSlotDestroyed(this);
      super.destroy();
    }
  }

  const pending = new Promise<never>(() => {});
  const attempted = jest.fn();

  function Gate({ blocked }: { blocked: boolean }) {
    if (blocked) {
      attempted();

      throw pending;
    }

    return null;
  }

  const abortTree = (blocked: boolean) => (
    <Suspense fallback="pending">
      <Fluxdown
        plugins={blocked ? { renders: [AbortHydrateRender], slots: [AbortHydrateSlot] } : undefined}
        text="initial"
      />
      <Gate blocked={blocked} />
    </Suspense>
  );

  const registerSpy =
    typeof FinalizationRegistry === 'function'
      ? jest.spyOn(FinalizationRegistry.prototype, 'register')
      : null;

  try {
    const abortContainer = document.createElement('div');
    abortContainer.innerHTML = renderToString(abortTree(false));
    registerSpy?.mockClear();

    const abortView = render(abortTree(true), { container: abortContainer, hydrate: true });
    await act(async () => {});

    expect(attempted).toHaveBeenCalled();

    abortView.unmount();
    await act(async () => {});

    // Simulate GC invoking the registered non-blocking fallback for the aborted document.
    if (registerSpy) {
      expect(registerSpy.mock.calls.length).toBeGreaterThan(0);

      for (const call of registerSpy.mock.calls) {
        const dispose = call[1] as (() => void) | undefined;
        dispose?.();
      }

      expect(abortRenderDestroyed).toHaveBeenCalledTimes(abortRenderInstances.size);
      expect(abortSlotDestroyed).toHaveBeenCalledTimes(abortSlotInstances.size);
    }
  } finally {
    registerSpy?.mockRestore();
  }
});

test('parent useLayoutEffect reads rendered DOM and ref on initial mount in a single commit', () => {
  const measurements: Array<{ text: string; hasParagraph: boolean; refLive: boolean }> = [];
  let commits = 0;

  function Parent() {
    const hostRef = useRef<HTMLDivElement>(null);
    const fluxdownRef = useRef<FluxdownRef>(null);

    useLayoutEffect(() => {
      const host = hostRef.current;

      measurements.push({
        text: host?.textContent ?? '',
        hasParagraph: Boolean(host?.querySelector('p')),
        refLive: Boolean(fluxdownRef.current && !fluxdownRef.current.value.closed),
      });
    }, []);

    return (
      <div ref={hostRef}>
        <Profiler
          id="fluxdown-initial-mount"
          onRender={() => {
            commits += 1;
          }}
        >
          <Fluxdown ref={fluxdownRef} text="single commit dom" />
        </Profiler>
      </div>
    );
  }

  render(<Parent />);

  expect(commits).toBe(1);
  expect(measurements).toEqual([{ text: 'single commit dom', hasParagraph: true, refLive: true }]);
});

test('useMergePlugins keeps referential stability across structurally equal inline plugin arrays', () => {
  class StablePlugin extends BaseReactRenderPlugin {
    static readonly key = 'merge-stable';

    override match() {
      return false;
    }

    override render() {
      return null;
    }
  }

  const presets: IPluginItem[] = [{ renders: [StablePlugin as unknown as IReactRenderPluggable] }];

  const { result, rerender } = renderHook(
    ({ extra }: { extra: IPluginItem[] }) => useMergePlugins(presets, extra),
    {
      initialProps: {
        extra: [{ renders: [StablePlugin as unknown as IReactRenderPluggable] }],
      },
    },
  );

  const initialMerged = result.current;

  for (let i = 0; i < 10; i += 1) {
    rerender({
      extra: [{ renders: [StablePlugin as unknown as IReactRenderPluggable] }],
    });
    expect(result.current).toBe(initialMerged);
  }
});

test('high-frequency streaming with inline plugins, style, and theme bounds renders and core emissions', async () => {
  const paragraphRenders = new Map<string, number>();

  class TrackedParagraph extends BaseReactRenderPlugin {
    static readonly key = 'stream-inline-tracked-p';

    override readonly config = { priority: PluginPriority.High };

    override match({ node }: { node: ReactRenderParams['node'] }) {
      return node.type === 'element' && node.tagName === 'p';
    }

    override render({ node, renderChildren }: ReactRenderParams) {
      const firstChild = node.type === 'element' ? node.children[0] : undefined;
      const tag = firstChild?.type === 'text' ? firstChild.value.slice(0, 4) : 'other';

      paragraphRenders.set(tag, (paragraphRenders.get(tag) ?? 0) + 1);

      return <p>{renderChildren()}</p>;
    }
  }

  const ref = createRef<FluxdownRef>();
  let coreEmissions = 0;
  let text = 'Blk0 ';

  const view = render(
    <Fluxdown
      ref={ref}
      plugins={[{ renders: [TrackedParagraph as unknown as IReactRenderPluggable] }]}
      streaming={{ smooth: false, effect: false, repairEnding: true }}
      style={{ maxWidth: 640 }}
      theme={{ tokens: { colors: { fg: '#111' } } }}
      text={text}
    />,
  );

  const sub = ref.current?.value.subscribe(() => {
    coreEmissions += 1;
  });

  for (let i = 1; i <= 60; i += 1) {
    if (i % 20 === 0) {
      text += `\n\nBlk${i / 20} `;
    }

    text += `w${i} `;

    view.rerender(
      <Fluxdown
        ref={ref}
        plugins={[{ renders: [TrackedParagraph as unknown as IReactRenderPluggable] }]}
        streaming={{ smooth: false, effect: false, repairEnding: true }}
        style={{ maxWidth: 640 }}
        theme={{ tokens: { colors: { fg: '#111' } } }}
        text={text}
      />,
    );
  }

  expect(view.container.textContent).toContain('w60');
  expect(paragraphRenders.get('Blk0')).toBeLessThanOrEqual(21);
  expect(paragraphRenders.get('Blk1')).toBeLessThanOrEqual(21);
  expect(paragraphRenders.get('Blk2')).toBeLessThanOrEqual(21);
  expect(coreEmissions).toBeLessThanOrEqual(5);

  sub?.unsubscribe();
  view.unmount();
  await act(async () => {});
});

test('same-frame smooth true->false with text update publishes atomically without creating a ticker', async () => {
  const ticker = createManualTicker();
  const scheduler = createStepScheduler(1);
  const ref = createRef<FluxdownRef>();

  const view = render(
    <Fluxdown
      ref={ref}
      streaming={{ smooth: { enabled: true, ticker: ticker.Ticker, scheduler }, effect: false }}
      text="initial"
    />,
  );

  expect(ticker.instances).toHaveLength(0);

  let emissions = 0;
  const sub = ref.current?.value.subscribe(() => {
    emissions += 1;
  });
  emissions = 0;

  view.rerender(<Fluxdown ref={ref} streaming={false} text="initial plus immediate final" />);

  expect(ticker.instances).toHaveLength(0);
  expect(view.container.textContent).toBe('initial plus immediate final');
  expect(emissions).toBeLessThanOrEqual(1);

  sub?.unsubscribe();
  view.unmount();
  await act(async () => {});
});

const activityTest = ActivityComponent ? test : test.skip;

activityTest(
  'recovers a live core and streamed text after React 19 Activity hides and reveals the tree',
  async () => {
    const Activity = ActivityComponent!;
    const ref = createRef<FluxdownRef>();
    const tree = (mode: 'visible' | 'hidden', text: string) => (
      <Activity mode={mode}>
        <Fluxdown ref={ref} text={text} />
      </Activity>
    );

    const view = render(tree('visible', 'first'));

    expect(view.container.textContent).toBe('first');
    expect(ref.current?.value.closed).toBe(false);

    view.rerender(tree('hidden', 'hidden'));
    await act(async () => {});

    view.rerender(tree('visible', 'visible again'));
    await act(async () => {});

    expect(view.container.textContent).toBe('visible again');
    expect(ref.current?.value.closed).toBe(false);

    view.rerender(tree('visible', 'streamed after reveal'));

    expect(view.container.textContent).toBe('streamed after reveal');

    view.unmount();
    await act(async () => {});
  },
);
