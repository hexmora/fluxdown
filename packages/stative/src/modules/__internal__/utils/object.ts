import { isObject } from './guards';

export const has = (object: unknown, key: PropertyKey): boolean => {
  return isObject(object) && Object.hasOwn(object, key);
};

export const values = <T>(object: Record<string, T> | ArrayLike<T> | null | undefined): T[] => {
  return isObject(object) ? (Object.values(object) as T[]) : [];
};

export function forOwn<T extends object>(
  object: T | null | undefined,
  iteratee: (value: T[keyof T], key: string, object: T) => unknown,
): T | null | undefined {
  if (!isObject(object)) {
    return object;
  }

  for (const key of Object.keys(object)) {
    const result = iteratee((object as Record<string, T[keyof T]>)[key]!, key, object);

    if (result === false) {
      break;
    }
  }

  return object;
}

export function mapValues<T extends object, R>(
  object: T | null | undefined,
  iteratee: (value: T[keyof T], key: string, object: T) => R,
): { [K in keyof T]: R } {
  const result = {} as Record<string, R>;

  if (!isObject(object)) {
    return result as { [K in keyof T]: R };
  }

  for (const key of Object.keys(object)) {
    result[key] = iteratee((object as Record<string, T[keyof T]>)[key]!, key, object);
  }

  return result as { [K in keyof T]: R };
}
