import type { IBlockMeta, IBlockState, IBlockStateCloneParams, IRangeState } from '@fluxdown/types';
import type { IReactiveState, IReadableClosure, StateClosureMode } from 'stative';

import { assert } from '@fluxdown/utils';
import { BaseStateClosure, ReactiveState, toClosure } from 'stative';

import type { BaseBlockItemInputs, BlockItemClass } from './type';

export abstract class BaseBlockItem<T>
  extends BaseStateClosure<T, BaseBlockItemInputs<T>>
  implements IBlockState<T>
{
  private __rangeSource: IReadableClosure<IRangeState | null> | null;

  private baseLengthSource: IReadableClosure<number> | null = null;

  private lengthSource: IReadableClosure<number> | null = null;

  private initialized = false;

  private baseLengthSnapshot?: number | { error: unknown };

  constructor(inputs: BaseBlockItemInputs<T>) {
    super(inputs);

    const { range } = this.inputs;

    this.__rangeSource = range ? this.create(range) : null;
  }

  protected override get mode(): StateClosureMode {
    return 'view';
  }

  override get value(): IReactiveState<T> {
    const value = super.value;

    this.initialized = true;

    return value;
  }

  get meta(): IReactiveState<IBlockMeta> {
    const { meta } = this.inputs;

    return meta.value;
  }

  get range(): IReactiveState<IRangeState | null> {
    return this.rangeSource.value;
  }

  get length(): IReactiveState<number> {
    return (this.lengthSource ??= this.getLengthState()).value;
  }

  get baseLength(): IReactiveState<number> {
    return (this.baseLengthSource ??= this.getBaseLengthState()).value;
  }

  protected abstract slice(value: T, start: number, end: number): T;

  protected abstract lengthOf(value: T): number;

  protected render() {
    const { mapper, source, range } = this.inputs;

    if (!range && !mapper) {
      return source;
    }

    const rawValue = this.map([source, this.rangeSource], ([currentValue, currentRange]) => {
      if (!currentRange) {
        return currentValue;
      }

      const { start = 0, end = Infinity } = currentRange;

      return this.slice(currentValue, start, end);
    });

    if (mapper) {
      return mapper(rawValue.value, this);
    }

    return rawValue;
  }

  private get rangeSource() {
    if (this.__rangeSource) {
      return this.__rangeSource;
    }

    assert(!this.destroyed, 'Cannot set up a destroyed state closure.');

    return (this.__rangeSource = this.create<IRangeState | null>(null));
  }

  protected getLengthState() {
    const output = this.value;

    if (this.destroyed) {
      return toClosure(ReactiveState.of(this.lengthOf(output.value)));
    }

    return this.map(output, (currentValue) => {
      return this.lengthOf(currentValue);
    });
  }

  private getBaseLengthState() {
    const { source } = this.inputs;

    if (this.destroyed) {
      const snapshot = this.baseLengthSnapshot;

      if (typeof snapshot === 'object') {
        throw snapshot.error;
      }

      return toClosure(ReactiveState.of(snapshot ?? this.lengthOf(source.value.value)));
    }

    return this.map(source, (currentValue) => {
      return this.lengthOf(currentValue);
    });
  }

  fork({ meta, mapper, range }: IBlockStateCloneParams<T> = {}): IBlockState<T> {
    const { mapper: inputMapper, source, meta: inputMeta } = this.inputs;

    const Block = this.constructor as BlockItemClass<T>;

    return new Block({
      source,
      meta: toClosure(meta ?? inputMeta),
      range: toClosure(range ?? this.rangeSource),
      mapper: mapper ?? inputMapper,
    });
  }

  override destroy() {
    if (!this.destroyed && this.initialized && !this.baseLengthSource) {
      try {
        const source = this.inputs.source.value;

        // A shared source may outlive the block and continue publishing.
        if (!source.closed) {
          this.baseLengthSnapshot = this.lengthOf(source.value);
        }
      } catch (error) {
        this.baseLengthSnapshot = { error };
      }
    }

    super.destroy();
  }
}
