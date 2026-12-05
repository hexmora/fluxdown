import type { IBlockMeta, IRangeState } from '@fluxdown/types';

import {
  D,
  type IReadableClosure,
  MutableState,
  once,
  ReactiveState,
  render,
  S,
  type StateClosureInputProps,
  useClearable,
  useMap,
} from 'stative';

import type { BaseBlockItemInputs } from '../type';

import { countStateObservers } from '../../../../../../../scripts/testing/state';
import { BaseBlockItem } from '../index';

class TextBlock extends BaseBlockItem<string> {
  protected slice(value: string, start: number, end: number): string {
    return value.slice(start, end);
  }

  protected lengthOf(value: string): number {
    return value.length;
  }
}

const renderTextBlock = (inputs: StateClosureInputProps<BaseBlockItemInputs<string>>) => {
  return render(S([TextBlock, inputs]));
};

const createMeta = () =>
  MutableState.of<IBlockMeta>({
    key: 'block',
    sourceText: 'value',
    charStart: 0,
    charEnd: 5,
    currentIndex: 0,
    blockCount: 1,
  });

describe('BaseBlockItem', () => {
  test('reads closed late length snapshots from a destroyed initialized fork', () => {
    const source = MutableState.of('value');
    const block = renderTextBlock({ source, meta: createMeta() });
    const fork = block.fork({ range: MutableState.of({ start: 1 }) });
    expect(fork.value.value).toBe('alue');

    fork.destroy();
    const observers = countStateObservers(source);
    source.next('updated again');

    expect([fork.length.value, fork.baseLength.value]).toEqual([4, 5]);
    expect([fork.length.closed, fork.baseLength.closed]).toEqual([true, true]);
    expect(countStateObservers(source)).toBe(observers);
    expect([fork.length.value, fork.baseLength.value]).toEqual([4, 5]);
    block.destroy();
  });

  test('keeps value and lazy range errors for an unopened destroyed block', () => {
    const block = renderTextBlock({ source: MutableState.of('value'), meta: createMeta() });
    block.destroy();
    expect(() => block.value).toThrow('Cannot set up a destroyed state closure.');
    expect(() => block.range).toThrow('Cannot set up a destroyed state closure.');
  });
  test('keeps input subscriptions lazy until the corresponding values are read', () => {
    const source = MutableState.of('value');
    const meta = createMeta();
    const range = MutableState.of<IRangeState | null>({ start: 1 });
    const block = renderTextBlock({ source, meta, range });

    expect([source, meta, range].map(countStateObservers)).toEqual([0, 0, 0]);

    expect(block.baseLength.value).toBe(5);
    expect(countStateObservers(source)).toBe(1);
    expect(countStateObservers(meta)).toBe(0);
    expect(countStateObservers(range)).toBe(0);

    expect(block.value.value).toBe('alue');
    expect(countStateObservers(range)).toBe(1);
    expect(countStateObservers(meta)).toBe(0);

    block.destroy();

    expect([source, meta, range].map(countStateObservers)).toEqual([0, 0, 0]);
  });

  test('clears internally constructed states without destroying its inputs', () => {
    const source = MutableState.of('value');
    const meta = createMeta();
    const range = MutableState.of<IRangeState | null>({ start: 1 });
    const block = renderTextBlock({ source, meta, range });

    expect(block.value.value).toBe('alue');
    expect(block.length.value).toBe(4);
    const baseLength = block.baseLength;
    expect(countStateObservers(source)).toBeGreaterThan(0);
    expect(countStateObservers(range)).toBeGreaterThan(0);

    block.destroy();

    expect(block.value.closed).toBe(true);
    expect(block.length.closed).toBe(true);
    expect(baseLength.closed).toBe(true);
    expect(source.closed).toBe(false);
    expect(meta.closed).toBe(false);
    expect(range.closed).toBe(false);
    expect(countStateObservers(source)).toBe(0);
    expect(countStateObservers(range)).toBe(0);
  });

  test('binds its internally constructed fallback range to its lifecycle', () => {
    const source = MutableState.of('value');
    const meta = createMeta();
    const block = renderTextBlock({ source, meta });
    const rangeDestroy = jest.spyOn(block.range as ReactiveState<IRangeState | null>, 'destroy');

    block.destroy();

    expect(rangeDestroy).toHaveBeenCalledTimes(1);
    expect(source.closed).toBe(false);
    expect(meta.closed).toBe(false);
  });

  test('does not destroy a state returned by an external mapper', () => {
    const source = MutableState.of('value');
    const meta = createMeta();
    const mapped = MutableState.of('mapped');
    const block = renderTextBlock({ source, meta, mapper: D(() => mapped) });

    expect(block.value.value).toBe('mapped');
    expect(countStateObservers(mapped)).toBe(0);

    const subscription = block.value.subscribe(() => {});

    expect(countStateObservers(mapped)).toBe(1);

    block.destroy();

    expect(mapped.closed).toBe(false);
    expect(countStateObservers(mapped)).toBe(0);
    expect(subscription.closed).toBe(true);
  });

  test('owns mapper-returned closures independently for each block and fork', () => {
    const destroyed = jest.fn();

    const Uppercase = once(function Uppercase({ source }: { source: IReadableClosure<string> }) {
      useClearable(destroyed);

      return useMap(source, (value) => value.toUpperCase());
    });

    const source = MutableState.of('value');

    const meta = createMeta();

    const range = MutableState.of<IRangeState | null>({ start: 1 });

    const block = renderTextBlock({
      source,
      meta,
      mapper: D((value) => render(S([Uppercase, { source: value }]))),
    });

    const fork = block.fork({ range });

    expect(block.value.value).toBe('VALUE');

    expect(fork.value.value).toBe('ALUE');

    block.destroy();

    block.destroy();

    expect(destroyed).toHaveBeenCalledTimes(1);

    source.next('changed');

    expect(fork.value.value).toBe('HANGED');

    range.next({ start: 2, end: 5 });

    expect(fork.value.value).toBe('ANG');

    fork.destroy();

    expect(destroyed).toHaveBeenCalledTimes(2);

    expect([source, meta, range].every((state) => !state.closed)).toBe(true);

    expect([source, meta, range].map(countStateObservers)).toEqual([0, 0, 0]);
  });

  test('renders a concrete fork without taking ownership of shared inputs', () => {
    const source = MutableState.of('value');
    const meta = createMeta();
    const range = MutableState.of<IRangeState | null>({ start: 2 });
    const block = renderTextBlock({ source, meta });

    const fork = block.fork({ range });

    expect(fork).toBeInstanceOf(TextBlock);
    expect(fork.value.value).toBe('lue');

    fork.destroy();

    expect(source.closed).toBe(false);
    expect(meta.closed).toBe(false);
    expect(range.closed).toBe(false);
    expect(block.value.value).toBe('value');

    block.destroy();
  });

  test('retains shared readable inputs until both a block and its fork are destroyed', () => {
    const source = MutableState.of('value');
    const meta = createMeta();
    const block = renderTextBlock({ source, meta });
    const fork = block.fork();

    expect(fork.value.value).toBe('value');

    block.destroy();
    source.next('updated');

    expect(fork.value.value).toBe('updated');
    expect(source.closed).toBe(false);

    fork.destroy();

    expect(countStateObservers(source)).toBe(0);
    expect(source.closed).toBe(false);
  });
});
