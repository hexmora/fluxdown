import { isArray, isFunction, isNil, isObject, isUndefined } from './guards';
import { forOwn } from './object';

type Iteratee<T, R = unknown> = ((value: T) => R) | keyof T;

const resolveIteratee = <T, R = unknown>(item: T, iteratee: Iteratee<T, R>): R => {
  return isFunction(iteratee) ? iteratee(item) : (item[iteratee] as R);
};

const compareSortKeys = (left: unknown, right: unknown): number => {
  if (left === right) {
    return 0;
  }

  if (isUndefined(left)) {
    return 1;
  }

  if (isUndefined(right)) {
    return -1;
  }

  if (left === null) {
    return 1;
  }

  if (right === null) {
    return -1;
  }

  return (left as number | string) < (right as number | string) ? -1 : 1;
};

export function castArray<T>(value: readonly T[]): T[];
export function castArray<T>(value: T | readonly T[]): T[];
export function castArray(): [];
export function castArray<T>(...args: [] | [T | readonly T[]]): T[] {
  if (args.length === 0) {
    return [];
  }

  const value = args[0];

  return isArray(value) ? [...value] : [value as T];
}

export const concat = <T>(array: readonly T[], ...values: (T | readonly T[])[]): T[] => {
  const result = [...array];

  for (const item of values) {
    if (isArray(item)) {
      result.push(...item);
    } else {
      result.push(item as T);
    }
  }

  return result;
};

export const differenceBy = <T, U = T>(
  array: readonly T[] | null | undefined,
  values: readonly U[] | null | undefined,
  iteratee: ((value: T | U) => unknown) | (keyof T & keyof U),
): T[] => {
  if (!array || array.length === 0) {
    return [];
  }

  if (!values || values.length === 0) {
    return [...array];
  }

  const excluded = new Set<unknown>();

  for (const item of values) {
    excluded.add(isFunction(iteratee) ? iteratee(item) : item[iteratee]);
  }

  const result: T[] = [];

  for (const item of array) {
    const key = isFunction(iteratee) ? iteratee(item) : item[iteratee];

    if (!excluded.has(key)) {
      result.push(item);
    }
  }

  return result;
};

export const every = <T>(
  collection: readonly T[] | null | undefined,
  predicate: (value: T, index: number, collection: readonly T[]) => unknown,
): boolean => {
  if (!collection) {
    return true;
  }

  for (let index = 0; index < collection.length; index += 1) {
    if (!predicate(collection[index]!, index, collection)) {
      return false;
    }
  }

  return true;
};

export const findLast = <T>(
  collection: readonly T[] | null | undefined,
  predicate: (value: T, index: number, collection: readonly T[]) => unknown,
): T | undefined => {
  if (!collection) {
    return undefined;
  }

  for (let index = collection.length - 1; index >= 0; index -= 1) {
    const item = collection[index]!;

    if (predicate(item, index, collection)) {
      return item;
    }
  }

  return undefined;
};

export function first(array: string | null | undefined): string | undefined;
export function first<T>(array: ArrayLike<T> | null | undefined): T | undefined;
export function first<T>(array: ArrayLike<T> | string | null | undefined): T | string | undefined {
  return array && array.length > 0 ? array[0] : undefined;
}

export function forEach<T>(
  collection: readonly T[] | null | undefined,
  iteratee: (value: T, index: number, collection: readonly T[]) => unknown,
): readonly T[] | null | undefined;
export function forEach<T extends object>(
  collection: T | null | undefined,
  iteratee: (value: T[keyof T], key: string, collection: T) => unknown,
): T | null | undefined;
export function forEach(
  collection: unknown,
  iteratee: (value: never, key: never, collection: never) => unknown,
): unknown {
  if (isNil(collection)) {
    return collection;
  }

  if (isArray(collection)) {
    for (let index = 0; index < collection.length; index += 1) {
      const result = (
        iteratee as (value: unknown, index: number, list: readonly unknown[]) => unknown
      )(collection[index], index, collection);

      if (result === false) {
        break;
      }
    }

    return collection;
  }

  if (isObject(collection)) {
    return forOwn(collection, iteratee as (value: unknown, key: string, object: object) => unknown);
  }

  return collection;
}

export function last(array: string | null | undefined): string | undefined;
export function last<T>(array: ArrayLike<T> | null | undefined): T | undefined;
export function last<T>(array: ArrayLike<T> | string | null | undefined): T | string | undefined {
  return array && array.length > 0 ? array[array.length - 1] : undefined;
}

export function nth(array: string | null | undefined, index?: number): string | undefined;
export function nth<T>(array: ArrayLike<T> | null | undefined, index?: number): T | undefined;
export function nth<T>(
  array: ArrayLike<T> | string | null | undefined,
  index = 0,
): T | string | undefined {
  if (!array || array.length === 0) {
    return undefined;
  }

  const normalized = index < 0 ? array.length + index : index;

  if (normalized < 0 || normalized >= array.length) {
    return undefined;
  }

  return array[normalized];
}

export const reverse = <T>(array: T[]): T[] => {
  const result = [...array];

  result.reverse();

  return result;
};

export const sortBy = <T>(
  collection: readonly T[] | null | undefined,
  ...iteratees: (Iteratee<T> | readonly Iteratee<T>[])[]
): T[] => {
  if (!collection || collection.length === 0) {
    return [];
  }

  const flatIteratees: Iteratee<T>[] = [];

  for (const item of iteratees) {
    if (isArray(item)) {
      flatIteratees.push(...item);
    } else {
      flatIteratees.push(item as Iteratee<T>);
    }
  }

  if (flatIteratees.length === 0) {
    const sorted = [...collection];

    sorted.sort(compareSortKeys);

    return sorted;
  }

  const decorated = collection.map((item, index) => ({
    item,
    index,
    keys: flatIteratees.map((iteratee) => resolveIteratee(item, iteratee)),
  }));

  decorated.sort((left, right) => {
    for (let index = 0; index < left.keys.length; index += 1) {
      const diff = compareSortKeys(left.keys[index], right.keys[index]);

      if (diff !== 0) {
        return diff;
      }
    }

    return left.index - right.index;
  });

  return decorated.map(({ item }) => item);
};

export const sortedIndex = <T>(array: readonly T[] | null | undefined, value: T): number => {
  if (!array || array.length === 0) {
    return 0;
  }

  let low = 0;
  let high = array.length;

  while (low < high) {
    const mid = (low + high) >>> 1;

    if (array[mid]! < value) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return low;
};

export const sumBy = <T>(
  array: readonly T[] | null | undefined,
  iteratee: Iteratee<T, number>,
): number => {
  if (!array || array.length === 0) {
    return 0;
  }

  let total = 0;

  for (const item of array) {
    const value = resolveIteratee(item, iteratee);

    if (!isUndefined(value)) {
      total += value;
    }
  }

  return total;
};

export const tail = <T>(array: readonly T[] | null | undefined): T[] => {
  return array && array.length > 1 ? array.slice(1) : [];
};

export const uniq = <T>(array: readonly T[] | null | undefined): T[] => {
  return array ? [...new Set(array)] : [];
};
