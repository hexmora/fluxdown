import { isFunction, isNil, isNumber, isObject, isString, isUndefined } from './guards';

const createRounder = (method: (value: number) => number) => {
  return (value: number, precision = 0): number => {
    if (precision === 0) {
      return method(value);
    }

    const factor = 10 ** precision;

    return method(value * factor) / factor;
  };
};

export const ceil = createRounder(Math.ceil);

export const floor = createRounder(Math.floor);

export const round = createRounder(Math.round);

export function clamp(value: number, upper: number): number;
export function clamp(value: number, lower: number, upper: number): number;
export function clamp(value: number, lower: number, upper?: number): number {
  if (isUndefined(upper)) {
    return Math.min(value, lower);
  }

  return Math.min(Math.max(value, lower), upper);
}

export const max = <T>(array: readonly T[] | null | undefined): T | undefined => {
  if (!array || array.length === 0) {
    return undefined;
  }

  let result: T | undefined;

  for (const item of array) {
    if (isNil(item) || (isNumber(item) && Number.isNaN(item))) {
      continue;
    }

    if (isUndefined(result) || item > result) {
      result = item;
    }
  }

  return result;
};

export const min = <T>(array: readonly T[] | null | undefined): T | undefined => {
  if (!array || array.length === 0) {
    return undefined;
  }

  let result: T | undefined;

  for (const item of array) {
    if (isNil(item) || (isNumber(item) && Number.isNaN(item))) {
      continue;
    }

    if (isUndefined(result) || item < result) {
      result = item;
    }
  }

  return result;
};

export const toNumber = (value: unknown): number => {
  if (isNumber(value)) {
    return value;
  }

  if (typeof value === 'symbol') {
    return Number.NaN;
  }

  let primitive = value;

  if (isObject(primitive)) {
    const raw = isFunction(primitive.valueOf) ? primitive.valueOf() : primitive;

    primitive = isObject(raw) ? String(raw) : raw;
  }

  if (!isString(primitive)) {
    return primitive === 0 ? primitive : Number(primitive);
  }

  const trimmed = primitive.trim();

  if (trimmed.length === 0) {
    return 0;
  }

  return Number(trimmed);
};
