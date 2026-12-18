import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { memo, type ReactNode, startTransition, StrictMode, Suspense, useState } from 'react';
import { MutableState } from 'stative';

import { useDeferredUnmount, useMemoValue, useStateOf, useStateValue, useStatic } from '..';
import { deferStoreChanges, flushStoreChanges, useStateSubscribe } from '../utils';

const strictWrapper = ({ children }: { children: ReactNode }) => (
  <StrictMode>{children}</StrictMode>
);

const compareById = (left: { id: number }, right: { id: number }) => left.id === right.id;

afterEach(async () => {
  cleanup();
  await act(async () => {});
  jest.restoreAllMocks();
});

describe('react-hooks lifecycle & streaming hardening', () => {
  test('StrictMode double-mount and unmount cleans up useStateValue subscriptions without duplicate active listeners or warnings', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const state = MutableState.of('initial');
    let activeSubscribers = 0;
    let maxActiveSubscribers = 0;

    const originalObserve = state.observe.bind(state);

    jest.spyOn(state, 'observe').mockImplementation((subscriber, options) => {
      activeSubscribers += 1;
      maxActiveSubscribers = Math.max(maxActiveSubscribers, activeSubscribers);

      const subscription = originalObserve(subscriber, options);
      let unsubscribed = false;

      return {
        get closed() {
          return subscription.closed;
        },
        unsubscribe: () => {
          if (!unsubscribed) {
            unsubscribed = true;
            activeSubscribers -= 1;
          }

          subscription.unsubscribe();
        },
      };
    });

    const Harness = () => <output>{useStateValue(state)}</output>;

    const view = render(
      <StrictMode>
        <Harness />
      </StrictMode>,
    );

    expect(view.container).toHaveTextContent('initial');
    expect(activeSubscribers).toBe(1);
    expect(maxActiveSubscribers).toBe(1);

    act(() => {
      state.next('updated');
    });

    expect(view.container).toHaveTextContent('updated');
    expect(activeSubscribers).toBe(1);

    view.unmount();

    expect(activeSubscribers).toBe(0);

    // Emitting after unmount must not trigger React setState warnings or errors.
    act(() => {
      state.next('after-unmount');
    });

    expect(consoleError).not.toHaveBeenCalled();
    state.complete();
  });

  test('useStateSubscribe cleanup is idempotent and cancels queued deferred notifications', () => {
    const state = MutableState.of('alpha');
    let unsubscribeCalls = 0;
    const originalObserve = state.observe.bind(state);

    jest.spyOn(state, 'observe').mockImplementation((subscriber, options) => {
      const subscription = originalObserve(subscriber, options);

      return {
        get closed() {
          return subscription.closed;
        },
        unsubscribe: () => {
          unsubscribeCalls += 1;
          subscription.unsubscribe();
        },
      };
    });

    const { result } = renderHook(() => useStateSubscribe(state));
    const onStoreChange = jest.fn();
    const cleanupSub = result.current(onStoreChange);

    // Queue a deferred notification, then unsubscribe before flush.
    deferStoreChanges(() => {
      state.next('beta');
    });

    cleanupSub();
    cleanupSub();

    flushStoreChanges();

    expect(unsubscribeCalls).toBe(1);
    expect(onStoreChange).not.toHaveBeenCalled();
    state.complete();
  });

  test('useDeferredUnmount survives StrictMode replay and runs callback exactly once on real unmount', async () => {
    const onUnmount = jest.fn();

    const { unmount } = renderHook(() => useDeferredUnmount(onUnmount), {
      wrapper: strictWrapper,
    });

    await act(async () => {});

    expect(onUnmount).not.toHaveBeenCalled();

    unmount();

    await waitFor(() => {
      expect(onUnmount).toHaveBeenCalledTimes(1);
    });
  });

  test('useDeferredUnmount runs the committed cleanup callback even when a pending transition suspends', async () => {
    const pending = new Promise<never>(() => {});
    const didRenderPending = jest.fn();
    const cleanupSpy = jest.fn();
    let change: (label: string) => void = jest.fn();

    function Child({ label }: { label: string }) {
      useDeferredUnmount(() => cleanupSpy(label));

      if (label === 'pending') {
        didRenderPending();

        throw pending;
      }

      return null;
    }

    function Parent() {
      const [label, setLabel] = useState('committed');
      change = setLabel;

      return (
        <Suspense fallback={null}>
          <Child label={label} />
        </Suspense>
      );
    }

    const view = render(<Parent />);

    await act(async () => {
      startTransition(() => change('pending'));
    });

    expect(didRenderPending).toHaveBeenCalled();

    view.unmount();
    await act(async () => {});

    expect(cleanupSpy.mock.calls).toEqual([['committed']]);
  });

  test('useStatic retains undefined and null factory results without re-invoking factory', () => {
    const undefinedFactory = jest.fn(() => undefined);
    const nullFactory = jest.fn(() => null);

    const { result, rerender } = renderHook(
      ({ tick }: { tick: number }) => ({
        tick,
        undef: useStatic(undefinedFactory),
        nil: useStatic(nullFactory),
      }),
      { initialProps: { tick: 0 } },
    );

    expect(result.current.undef).toBeUndefined();
    expect(result.current.nil).toBeNull();

    rerender({ tick: 1 });
    rerender({ tick: 2 });

    expect(undefinedFactory).toHaveBeenCalledTimes(1);
    expect(nullFactory).toHaveBeenCalledTimes(1);
  });

  test('useStateValue bounds re-renders during high-frequency incremental stream when selected slice is stable', () => {
    const state = MutableState.of({ chunk: 0, section: 0 });
    let renderCount = 0;

    const Harness = () => {
      renderCount += 1;
      const section = useStateValue(state, (value) => value.section);

      return <output>{section}</output>;
    };

    const view = render(<Harness />);

    expect(renderCount).toBe(1);

    const totalChunks = 60;

    for (let i = 1; i <= totalChunks; i += 1) {
      act(() => {
        state.next({ chunk: i, section: Math.floor(i / 20) });
      });
    }

    // 60 emissions only changed `section` 3 times (0 -> 1 -> 2 -> 3).
    expect(view.container).toHaveTextContent('3');
    expect(renderCount).toBeLessThanOrEqual(4);

    view.unmount();
    state.complete();
  });

  test('useMemoValue preserves reference across structurally equal updates and avoids child re-renders', () => {
    let childRenders = 0;

    const Child = memo(function Child({ config }: { config: { id: number; label: string } }) {
      childRenders += 1;

      return <span>{config.id}</span>;
    });

    const Parent = ({ id, label }: { id: number; label: string }) => {
      const stableConfig = useMemoValue({ id, label }, compareById);

      return <Child config={stableConfig} />;
    };

    const view = render(<Parent id={1} label="a" />);

    expect(childRenders).toBe(1);

    for (let i = 0; i < 20; i += 1) {
      view.rerender(<Parent id={1} label={`ignored-${i}`} />);
    }

    expect(childRenders).toBe(1);

    view.rerender(<Parent id={2} label="changed" />);

    expect(childRenders).toBe(2);
    expect(view.container).toHaveTextContent('2');
  });

  test('useStateOf suppresses updates on closed state after unmount without throwing', async () => {
    const { result, unmount } = renderHook(({ value }: { value: string }) => useStateOf(value), {
      initialProps: { value: 'alive' },
    });

    const state = result.current;

    unmount();

    await waitFor(() => {
      expect(state.closed).toBe(true);
    });
  });

  test('flushStoreChanges preserves remaining queued notifications when one listener throws', () => {
    const first = MutableState.of(0);
    const second = MutableState.of(0);
    const firstHook = renderHook(() => useStateSubscribe(first));
    const secondHook = renderHook(() => useStateSubscribe(second));
    const secondListener = jest.fn();

    const unsubFirst = firstHook.result.current(() => {
      throw new Error('listener boom');
    });
    const unsubSecond = secondHook.result.current(secondListener);

    deferStoreChanges(() => {
      first.next(1);
      second.next(1);
    });

    expect(() => flushStoreChanges()).toThrow('listener boom');

    // Remaining listener was re-queued and still runs on flush.
    flushStoreChanges();
    expect(secondListener).toHaveBeenCalledTimes(1);

    unsubFirst();
    unsubSecond();
    first.complete();
    second.complete();
  });
});
