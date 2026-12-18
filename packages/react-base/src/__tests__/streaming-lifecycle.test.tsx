import type { SmoothTickerClass } from '@fluxdown/core-plugins/plugins/mapper/smooth';
import type {
  AnySlotPluggable,
  IReactRenderPluggable,
  ParagraphProps,
  ReactRenderParams,
} from '@fluxdown/react-base-plugins/base';
import type { ReactNode } from 'react';

import {
  BaseSmoothScheduler,
  BaseSmoothTicker,
} from '@fluxdown/core-plugins/plugins/mapper/smooth';
import { BaseReactRenderPlugin, BaseSlotPlugin } from '@fluxdown/react-base-plugins/base';
import { PluginPriority } from '@fluxdown/types';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { createRef, Profiler, StrictMode, useLayoutEffect, useRef } from 'react';
import { MutableState } from 'stative';

import { RootReconciler } from '../components';
import { orderRenderPlugins } from '../components/block-reconciler/utils';
import { FluxdownBase, type FluxdownRef, isPropsEqual } from '../packs';
import { toBuildConfig } from '../packs/utils';
import { createDocument } from '../packs/utils/document';

const createManualTicker = () => {
  const instances: Array<{
    running: boolean;
    destroyCalls: number;
    tick: (timestamp: number) => void;
  }> = [];

  class ManualTicker extends BaseSmoothTicker {
    private active = false;

    destroyCalls = 0;

    private timestamp = 0;

    constructor() {
      super();
      instances.push(this);
    }

    get running(): boolean {
      return this.active;
    }

    override now(): number {
      return this.timestamp;
    }

    start(): number {
      this.active = true;

      return this.timestamp;
    }

    stop(): void {
      this.active = false;
    }

    tick(timestamp: number): void {
      this.timestamp = timestamp;

      if (this.active) {
        this.subject.next(timestamp);
      }
    }

    override destroy(): void {
      if (this.destroyed) {
        return;
      }

      this.destroyCalls += 1;
      this.active = false;
      super.destroy();
    }
  }

  return {
    Ticker: ManualTicker as unknown as SmoothTickerClass,
    instances,
  };
};

class StepScheduler extends BaseSmoothScheduler {
  protected readonly defaultTuple = [];

  private cursor = 0;

  override get idle(): boolean {
    return true;
  }

  override reset(index = 0): void {
    super.reset(index);
    this.cursor = index;
  }

  start(_timestamp: number, index = 0): void {
    this.reset(index);
  }

  tick(): number {
    const distance = Math.min(1, Math.max(0, this.fullIndex - this.cursor));

    this.cursor += distance;

    return distance;
  }
}

class TextRenderPlugin extends BaseReactRenderPlugin {
  static readonly key = 'base-lifecycle-text';

  override match() {
    return true;
  }

  override render({ getProps, node, renderChildren }: ReactRenderParams) {
    if (node.type === 'text') {
      return node.value;
    }

    if (node.type === 'element' && node.tagName === 'a') {
      return (
        <a data-href={String(getProps().href ?? '')} href={String(getProps().href ?? '')}>
          {renderChildren()}
        </a>
      );
    }

    if (node.type === 'element' && node.tagName === 'p') {
      return <p>{renderChildren()}</p>;
    }

    return renderChildren();
  }
}

afterEach(async () => {
  cleanup();
  await act(async () => {});
  jest.restoreAllMocks();
});

describe('react-base StrictMode, streaming, and rapid config switching', () => {
  test('StrictMode mount and unmount initializes and destroys plugins exactly once without leaks or warnings', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let created = 0;
    let destroyed = 0;

    class TrackedPlugin extends BaseReactRenderPlugin {
      static readonly key = 'strict-tracked';

      constructor() {
        super();
        created += 1;
      }

      override match() {
        return true;
      }

      override render({ node, renderChildren }: ReactRenderParams) {
        return node.type === 'text' ? node.value : renderChildren();
      }

      override destroy() {
        destroyed += 1;
      }
    }

    const ref = createRef<FluxdownRef>();

    const view = render(
      <StrictMode>
        <FluxdownBase
          ref={ref}
          plugins={{ renders: [TrackedPlugin as unknown as IReactRenderPluggable] }}
          text="strict hello"
        />
      </StrictMode>,
    );

    expect(view.container).toHaveTextContent('strict hello');
    expect(created).toBe(1);
    expect(destroyed).toBe(0);

    const core = ref.current;

    expect(core).not.toBeNull();

    view.unmount();

    await waitFor(() => {
      expect(destroyed).toBe(1);
      expect(core?.value.closed).toBe(true);
    });

    expect(created).toBe(1);
    expect(consoleError).not.toHaveBeenCalled();
  });

  test('RootReconciler cleans up subscriptions in StrictMode without leaking active observers', () => {
    const source = MutableState.of<ReactNode[]>([<p key="a">first</p>]);
    let activeSubs = 0;
    const originalObserve = source.observe.bind(source);

    jest.spyOn(source, 'observe').mockImplementation((subscriber, options) => {
      activeSubs += 1;
      const sub = originalObserve(subscriber, options);
      let closed = false;

      return {
        get closed() {
          return sub.closed;
        },
        unsubscribe: () => {
          if (!closed) {
            closed = true;
            activeSubs -= 1;
          }

          sub.unsubscribe();
        },
      };
    });

    const view = render(
      <StrictMode>
        <RootReconciler>{source}</RootReconciler>
      </StrictMode>,
    );

    expect(view.container).toHaveTextContent('first');
    expect(activeSubs).toBe(1);

    act(() => {
      source.next([<p key="a">first</p>, <p key="b">second</p>]);
    });

    expect(view.container).toHaveTextContent('firstsecond');

    view.unmount();

    expect(activeSubs).toBe(0);
    expect(source.closed).toBe(false);

    source.complete();
  });

  test('streaming incremental chunks bounds completed block renders and core.value emissions', async () => {
    const paragraphRenderCounts = new Map<string, number>();

    class CountingParagraphPlugin extends BaseReactRenderPlugin {
      static readonly key = 'counting-p';

      override match() {
        return true;
      }

      override render({ node, renderChildren }: ReactRenderParams) {
        if (node.type === 'text') {
          return node.value;
        }

        if (node.type === 'element' && node.tagName === 'p') {
          const firstChild = node.children[0];
          const prefix = firstChild?.type === 'text' ? firstChild.value.slice(0, 6) : 'other';

          paragraphRenderCounts.set(prefix, (paragraphRenderCounts.get(prefix) ?? 0) + 1);

          return <p>{renderChildren()}</p>;
        }

        return renderChildren();
      }
    }

    const ref = createRef<FluxdownRef>();
    let coreEmissions = 0;

    // 3 paragraphs, 45 incremental chunks total (15 chunks per paragraph).
    let text = 'Para01 ';
    const view = render(
      <FluxdownBase
        ref={ref}
        plugins={[{ renders: [CountingParagraphPlugin as unknown as IReactRenderPluggable] }]}
        streaming={{ smooth: false, effect: false, repairEnding: true }}
        text={text}
      />,
    );

    const sub = ref.current?.value.subscribe(() => {
      coreEmissions += 1;
    });

    for (let p = 0; p < 3; p += 1) {
      if (p > 0) {
        text += `\n\nPara0${p + 1} `;
      }

      for (let c = 0; c < 15; c += 1) {
        text += `t${p}_${c} `;
        view.rerender(
          <FluxdownBase
            ref={ref}
            plugins={[{ renders: [CountingParagraphPlugin as unknown as IReactRenderPluggable] }]}
            streaming={{ smooth: false, effect: false, repairEnding: true }}
            text={text}
          />,
        );
      }
    }

    expect(view.container.querySelectorAll('p')).toHaveLength(3);
    // Completed paragraphs (Para01, Para02) must stop rendering once subsequent paragraphs begin.
    expect(paragraphRenderCounts.get('Para01')).toBeLessThanOrEqual(17);
    expect(paragraphRenderCounts.get('Para02')).toBeLessThanOrEqual(16);
    expect(paragraphRenderCounts.get('Para03')).toBeLessThanOrEqual(16);
    // core.value should only emit on structural block additions (<= 4), never 45 times.
    expect(coreEmissions).toBeLessThanOrEqual(4);

    sub?.unsubscribe();
    view.unmount();
    await act(async () => {});
  });

  test('batched updates prevent torn emissions and spurious tickers during rapid smooth/plugins/text switches', async () => {
    const ticker = createManualTicker();
    const ref = createRef<FluxdownRef>();
    let coreEmissions = 0;
    let aCreated = 0;
    let aDestroyed = 0;
    let bCreated = 0;
    let bDestroyed = 0;

    class PluginA extends BaseReactRenderPlugin {
      static readonly key = 'race-a';

      constructor() {
        super();
        aCreated += 1;
      }

      override match() {
        return true;
      }

      override render({ node, renderChildren }: ReactRenderParams) {
        return node.type === 'text' ? node.value : renderChildren();
      }

      override destroy() {
        aDestroyed += 1;
      }
    }

    class PluginB extends BaseReactRenderPlugin {
      static readonly key = 'race-b';

      constructor() {
        super();
        bCreated += 1;
      }

      override match() {
        return true;
      }

      override render({ node, renderChildren }: ReactRenderParams) {
        return node.type === 'text' ? node.value : renderChildren();
      }

      override destroy() {
        bDestroyed += 1;
      }
    }

    const view = render(
      <FluxdownBase
        ref={ref}
        plugins={{ renders: [PluginA as unknown as IReactRenderPluggable] }}
        streaming={{
          smooth: { enabled: true, ticker: ticker.Ticker, scheduler: StepScheduler },
          effect: false,
        }}
        text="init"
      />,
    );

    const sub = ref.current?.value.subscribe(() => {
      coreEmissions += 1;
    });

    const switches = 20;

    for (let i = 1; i <= switches; i += 1) {
      const smoothEnabled = i % 2 === 0;
      const Plugin = smoothEnabled ? PluginA : PluginB;

      view.rerender(
        <FluxdownBase
          ref={ref}
          plugins={{ renders: [Plugin as unknown as IReactRenderPluggable] }}
          streaming={
            smoothEnabled
              ? {
                  smooth: { enabled: true, ticker: ticker.Ticker, scheduler: StepScheduler },
                  effect: false,
                }
              : false
          }
          text={`step-${i}`}
        />,
      );
    }

    // Batched updates emit at most 1 core.value notification per switch (+ 1 initial).
    expect(coreEmissions).toBeLessThanOrEqual(switches + 1);
    // Disabling smooth simultaneously with text updates must never construct spurious tickers.
    expect(ticker.instances).toHaveLength(0);
    expect(view.container).toHaveTextContent(`step-${switches}`);

    sub?.unsubscribe();
    view.unmount();

    await waitFor(() => {
      expect(aDestroyed).toBe(aCreated);
      expect(bDestroyed).toBe(bCreated);
    });
  });

  test('rapid renderConfig (getProps) switching settles consistently with no stale callbacks', async () => {
    const plugins = { renders: [TextRenderPlugin as unknown as IReactRenderPluggable] };
    const staleSpy = jest.fn(() => ({ href: 'stale' }));
    const latestSpy = jest.fn(() => ({ href: 'latest' }));

    const view = render(
      <FluxdownBase getProps={staleSpy} plugins={plugins} text="[item](https://example.com)" />,
    );

    expect(view.container.querySelector('a')).toHaveAttribute('data-href', 'stale');
    staleSpy.mockClear();

    for (let i = 0; i < 15; i += 1) {
      const mode = i % 3;

      view.rerender(
        <FluxdownBase
          getProps={mode === 0 ? null : mode === 1 ? undefined : staleSpy}
          plugins={plugins}
          text="[item](https://example.com)"
        />,
      );
    }

    staleSpy.mockClear();

    view.rerender(
      <FluxdownBase getProps={latestSpy} plugins={plugins} text="[final](https://example.com)" />,
    );

    await waitFor(() => {
      expect(view.container.querySelector('a')).toHaveAttribute('data-href', 'latest');
      expect(view.container).toHaveTextContent('final');
    });

    expect(staleSpy).not.toHaveBeenCalled();
    expect(latestSpy).toHaveBeenCalled();
  });

  test('isPropsEqual short-circuits on text mismatch without traversing plugins or streaming', () => {
    const guardedLeft = new Proxy(
      { text: 'a', plugins: [], streaming: true },
      {
        get(target, prop) {
          if (prop === 'plugins' || prop === 'streaming') {
            throw new Error(`Unexpected read of ${String(prop)}`);
          }

          return target[prop as keyof typeof target];
        },
      },
    );

    const guardedRight = new Proxy(
      { text: 'b', plugins: [], streaming: false },
      {
        get(target, prop) {
          if (prop === 'plugins' || prop === 'streaming') {
            throw new Error(`Unexpected read of ${String(prop)}`);
          }

          return target[prop as keyof typeof target];
        },
      },
    );

    expect(isPropsEqual(guardedLeft, guardedRight)).toBe(false);
  });

  test('parent useLayoutEffect reads rendered DOM and ref on initial mount in a single commit', () => {
    const measured: Array<{ text: string; hasParagraph: boolean; hasRef: boolean }> = [];
    let commitCount = 0;

    function Parent() {
      const containerRef = useRef<HTMLDivElement>(null);
      const fluxdownRef = useRef<FluxdownRef>(null);

      useLayoutEffect(() => {
        const container = containerRef.current;

        measured.push({
          text: container?.textContent ?? '',
          hasParagraph: Boolean(container?.querySelector('p')),
          hasRef: Boolean(fluxdownRef.current && !fluxdownRef.current.value.closed),
        });
      }, []);

      return (
        <div ref={containerRef}>
          <Profiler
            id="initial-mount"
            onRender={() => {
              commitCount += 1;
            }}
          >
            <FluxdownBase
              plugins={{ renders: [TextRenderPlugin as unknown as IReactRenderPluggable] }}
              ref={fluxdownRef}
              text="first paint ready"
            />
          </Profiler>
        </div>
      );
    }

    render(<Parent />);

    expect(commitCount).toBe(1);
    expect(measured).toEqual([{ text: 'first paint ready', hasParagraph: true, hasRef: true }]);
  });

  test('createDocument.destroy closes core, slots, and all 10 own MutableStates in strict order', () => {
    const order: string[] = [];

    class DestroyTrackedRender extends BaseReactRenderPlugin {
      static readonly key = 'doc-destroy-render';

      override match() {
        return false;
      }

      override render() {
        return null;
      }

      override destroy() {
        order.push('render');
        super.destroy();
      }
    }

    class DestroyTrackedSlot extends BaseSlotPlugin<'Paragraph'> {
      static readonly key = 'doc-destroy-slot';

      readonly type = 'Paragraph';

      readonly Component = ({ children }: ParagraphProps) => <p>{children}</p>;

      override destroy() {
        order.push('slot');
        super.destroy();
      }
    }

    const doc = createDocument({
      build: toBuildConfig({ base: {}, repairEnding: false, idPrefix: 'doc-destroy' }),
      patches: [],
      text: 'destroy check',
      remarks: [],
      rehypes: [],
      repairs: [],
      mappers: [[], { smooth: { enabled: false } }],
      renders: [DestroyTrackedRender as unknown as IReactRenderPluggable],
      slots: [DestroyTrackedSlot as unknown as AnySlotPluggable],
      getProps: undefined,
    });

    // Force lazy graphs to initialize before teardown.
    void doc.core.value.value;
    void doc.slots.value.value;

    const origCoreDestroy = doc.core.destroy.bind(doc.core);
    const origSlotsDestroy = doc.slots.destroy.bind(doc.slots);

    jest.spyOn(doc.core, 'destroy').mockImplementation(() => {
      order.push('core');
      origCoreDestroy();
    });

    jest.spyOn(doc.slots, 'destroy').mockImplementation(() => {
      order.push('slots');
      origSlotsDestroy();
    });

    const stateNames = [
      'build',
      'patches',
      'rehypes',
      'remarks',
      'renders',
      'repairs',
      'mappers',
      'text',
      'getProps',
      'slotInputs',
    ];

    doc.inputStates.forEach((state, index) => {
      const origStateDestroy = state.destroy.bind(state);

      jest.spyOn(state, 'destroy').mockImplementation(() => {
        order.push(`state:${stateNames[index]}`);
        origStateDestroy();
      });
    });

    expect(doc.inputStates).toHaveLength(10);
    expect(doc.closed).toBe(false);

    doc.destroy();
    // Idempotent second destroy does nothing.
    doc.destroy();

    expect(doc.closed).toBe(true);
    expect(doc.core.value.closed).toBe(true);
    expect(doc.slots.value.closed).toBe(true);
    expect(doc.inputStates.every((state) => state.closed)).toBe(true);
    expect(order[0]).toBe('core');
    expect(order.indexOf('slots')).toBeGreaterThan(order.indexOf('core'));
    expect(order.indexOf('state:build')).toBeGreaterThan(order.indexOf('slots'));
    expect(order.slice(-10)).toEqual(stateNames.map((name) => `state:${name}`));
  });

  test('orderRenderPlugins reflects in-place priority and array mutations without stale cache', () => {
    class MutablePriorityPlugin extends BaseReactRenderPlugin {
      override readonly config: { priority: number };

      constructor(priority: number) {
        super();
        this.config = { priority };
      }

      override match() {
        return false;
      }

      override render() {
        return null;
      }
    }

    const first = new MutablePriorityPlugin(PluginPriority.Default);
    const second = new MutablePriorityPlugin(PluginPriority.Default);
    const plugins = [first, second];

    expect(orderRenderPlugins(plugins)[0]).toBe(second);

    first.config.priority = PluginPriority.High;
    expect(orderRenderPlugins(plugins)[0]).toBe(first);

    const third = new MutablePriorityPlugin(PluginPriority.High - 10);
    plugins.push(third);
    expect(orderRenderPlugins(plugins)[0]).toBe(third);
  });

  test('createDocument registers uncommitted instances with FinalizationRegistry and unregisters on commit', () => {
    if (typeof FinalizationRegistry !== 'function') {
      return;
    }

    const registerSpy = jest.spyOn(FinalizationRegistry.prototype, 'register');
    const unregisterSpy = jest.spyOn(FinalizationRegistry.prototype, 'unregister');

    const doc = createDocument({
      build: toBuildConfig({ base: {}, repairEnding: false, idPrefix: 'doc-gc' }),
      patches: [],
      text: 'gc fallback check',
      remarks: [],
      rehypes: [],
      repairs: [],
      mappers: [[], { smooth: { enabled: false } }],
      renders: [],
      slots: [],
      getProps: undefined,
    });

    expect(registerSpy).toHaveBeenCalledWith(doc, expect.any(Function), doc);

    // Invoking the registered fallback callback directly simulates GC on an abandoned document.
    const fallbackDispose = registerSpy.mock.calls[0]?.[1] as (() => void) | undefined;

    doc.commit();
    expect(unregisterSpy).toHaveBeenCalledWith(doc);

    // Fallback dispose still cleanly closes everything if invoked before destroy.
    fallbackDispose?.();
    expect(doc.closed).toBe(true);
    expect(doc.inputStates.every((state) => state.closed)).toBe(true);
  });
});
