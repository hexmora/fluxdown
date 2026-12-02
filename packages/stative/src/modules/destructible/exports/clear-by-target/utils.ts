import type { IDestructible } from '../../type';

import { isFunction, isObject } from '../../../__internal__';

export const isDestructible = (value: unknown): value is IDestructible => {
  return isObject(value) && 'destroy' in value && isFunction(value.destroy);
};
