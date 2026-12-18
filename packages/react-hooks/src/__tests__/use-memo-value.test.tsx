import { act, render, renderHook } from '@testing-library/react';
import { startTransition, Suspense, useState } from 'react';

import { useMemoValue } from '..';

describe('useMemoValue', () => {
  test('retains an equal value and replaces it when the comparison changes', () => {
    interface Value {
      id: number;
      label: string;
    }

    const initial: Value = { id: 1, label: 'initial' };

    const { result, rerender } = renderHook(
      ({ value }: { value: Value }) => useMemoValue(value, (left, right) => left.id === right.id),
      { initialProps: { value: initial } },
    );

    rerender({ value: { id: 1, label: 'equal but new' } });

    expect(result.current).toBe(initial);

    const changed: Value = { id: 2, label: 'changed' };

    rerender({ value: changed });

    expect(result.current).toBe(changed);
  });
});

test('retains the committed equivalent value after an abandoned render', async () => {
  const suspended = new Promise<never>(() => {});
  const attempted = jest.fn();
  let update: (index: number) => void = jest.fn();
  const values = [
    { id: 1, label: 'original' },
    { id: 2, label: 'abandoned' },
    { id: 1, label: 'equivalent' },
  ];

  function Value({ index }: { index: number }) {
    const current = useMemoValue(values[index], (left, right) => left.id === right.id);

    if (index === 1) {
      attempted();

      throw suspended;
    }

    return <output>{current.label}</output>;
  }

  function Harness() {
    const [index, setIndex] = useState(0);
    update = setIndex;

    return (
      <Suspense fallback={null}>
        <Value index={index} />
      </Suspense>
    );
  }

  const view = render(<Harness />);

  await act(async () => startTransition(() => update(1)));

  expect(attempted).toHaveBeenCalled();

  act(() => update(2));

  expect(view.container.textContent).toBe('original');
});
