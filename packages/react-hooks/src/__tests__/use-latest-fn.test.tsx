import { act, render, renderHook } from '@testing-library/react';
import { startTransition, Suspense, useLayoutEffect, useState } from 'react';
import { renderToString } from 'react-dom/server';

import { useLatestFn } from '..';

describe('useLatestFn', () => {
  test('keeps one function reference while invoking the latest closure', () => {
    const { result, rerender } = renderHook(
      ({ label }: { label: string }) => useLatestFn((suffix: string) => `${label}:${suffix}`),
      { initialProps: { label: 'first' } },
    );

    const initial = result.current;

    expect(initial('value')).toBe('first:value');

    rerender({ label: 'second' });

    expect(result.current).toBe(initial);
    expect(initial('value')).toBe('second:value');
  });

  test('preserves null and undefined and restores the same function when enabled again', () => {
    interface Props {
      target: ((value: number) => number) | null | undefined;
    }

    const initialProps: Props = { target: undefined };

    const { result, rerender } = renderHook(({ target }: Props) => useLatestFn(target), {
      initialProps,
    });

    expect(result.current).toBeUndefined();

    rerender({ target: (value) => value + 1 });

    const initial = result.current;

    expect(initial?.(1)).toBe(2);

    rerender({ target: null });

    expect(result.current).toBeNull();
    expect(initial?.(1)).toBeUndefined();

    rerender({ target: (value) => value + 2 });

    expect(result.current).toBe(initial);
    expect(initial?.(1)).toBe(3);

    rerender({ target: undefined });

    expect(result.current).toBeUndefined();
    expect(initial?.(1)).toBeUndefined();
  });
});

test('keeps the committed function while a new target suspends', async () => {
  const blocked = new Promise<never>(() => {});
  const attempted = jest.fn();
  const capture = jest.fn<void, [() => string]>();
  let update: (label: string) => void = jest.fn();

  function Callback({ label }: { label: string }) {
    const read = useLatestFn(() => label);

    useLayoutEffect(() => {
      capture(read);
    }, [read]);

    if (label === 'pending') {
      attempted();

      throw blocked;
    }

    return null;
  }

  function Harness() {
    const [label, setLabel] = useState('initial');
    update = setLabel;

    return (
      <Suspense fallback={null}>
        <Callback label={label} />
      </Suspense>
    );
  }

  render(<Harness />);
  const read = capture.mock.calls[0][0];

  await act(async () => startTransition(() => update('pending')));

  expect(attempted).toHaveBeenCalled();
  expect(read()).toBe('initial');

  act(() => update('final'));

  expect(read()).toBe('final');
});

function ServerHarness() {
  const read = useLatestFn(() => 'ssr-initial');

  return <output>{read()}</output>;
}

test('exposes the initial callback under SSR where insertion effects are a no-op', () => {
  expect(renderToString(<ServerHarness />)).toContain('ssr-initial');
});
