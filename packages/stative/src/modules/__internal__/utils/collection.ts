import { isArray, isNil, isObject } from './guards';
import { forOwn } from './object';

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
