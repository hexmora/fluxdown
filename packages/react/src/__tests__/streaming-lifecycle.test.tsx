import type { ParagraphProps, ReactRenderParams } from '@fluxdown/react-plugins/base';

import { BaseReactRenderPlugin, BaseSlotPlugin } from '@fluxdown/react-plugins/base';
import { act, render } from '@testing-library/react';
import { createRef, startTransition, StrictMode, Suspense, useState } from 'react';
import { renderToString } from 'react-dom/server';

import type { FluxdownRef } from '../packs/full';

import { Fluxdown } from '../packs/full';
import { createManualTicker, createStepScheduler } from './utils/smooth';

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
  expect(renderInstances.size).toBeGreaterThan(0);
  expect(slotInstances.size).toBeGreaterThan(0);
  expect(renderDestroyed.mock.calls.map(([instance]) => instance)).toHaveLength(
    renderInstances.size,
  );
  expect(new Set(renderDestroyed.mock.calls.map(([instance]) => instance))).toEqual(
    renderInstances,
  );
  expect(slotDestroyed.mock.calls.map(([instance]) => instance)).toHaveLength(slotInstances.size);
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
