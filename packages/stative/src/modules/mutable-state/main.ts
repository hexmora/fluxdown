import type { IMutableState, MutableStateParams } from './type';

import { noop } from '../__internal__';
import { ReactiveState } from '../reactive-state';

export class MutableState<T> extends ReactiveState<T> implements IMutableState<T> {
  static override of<T>(value: T): MutableState<T> {
    return new MutableState({
      initial: value,
      emitter: noop,
    });
  }

  constructor(params: MutableStateParams<T>) {
    super(params.emitter ? params : { ...params, emitter: noop });
  }

  next(value: T) {
    this._next(value);
  }

  error(error: unknown) {
    this._error(error);
  }

  complete() {
    this._complete();
  }

  toReadonly(): ReactiveState<T> {
    return this;
  }
}
