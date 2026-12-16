import { isArray, isNil, isNumber, isObject, isPlainObject, isString, isUndefined } from './guards';

type PropertyPath = PropertyKey | readonly PropertyKey[];

const isPathArray = (path: PropertyPath): path is readonly PropertyKey[] => isArray(path);

const isUnsafeKey = (key: PropertyKey): boolean =>
  key === '__proto__' || key === 'constructor' || key === 'prototype';

const toPathSegments = (path: PropertyPath): readonly PropertyKey[] => {
  if (isPathArray(path)) {
    return path;
  }

  if (isString(path) && path.includes('.')) {
    return path.split('.');
  }

  return [path];
};

const isIndexSegment = (segment: PropertyKey): boolean => {
  if (isNumber(segment)) {
    return Number.isInteger(segment) && segment >= 0;
  }

  if (!isString(segment) || segment.length === 0) {
    return false;
  }

  const parsed = Number(segment);

  return Number.isInteger(parsed) && parsed >= 0 && String(parsed) === segment;
};

export const has = (object: unknown, path: PropertyPath): boolean => {
  if (!isObject(object)) {
    return false;
  }

  if (!isPathArray(path)) {
    if (Object.hasOwn(object, path)) {
      return true;
    }

    if (!isString(path) || !path.includes('.')) {
      return false;
    }
  }

  const segments = toPathSegments(path);

  if (segments.length === 0) {
    return false;
  }

  let current: unknown = object;

  for (const segment of segments) {
    if (!isObject(current) || !Object.hasOwn(current, segment)) {
      return false;
    }

    current = (current as Record<PropertyKey, unknown>)[segment];
  }

  return true;
};

export const keys = (object: unknown): string[] => {
  return isObject(object) ? Object.keys(object) : [];
};

export const values = <T>(object: Record<string, T> | ArrayLike<T> | null | undefined): T[] => {
  return isObject(object) ? (Object.values(object) as T[]) : [];
};

export function toPairs<T>(object: Record<string, T> | null | undefined): [string, T][];
export function toPairs(object: object | null | undefined): [string, unknown][];
export function toPairs(object: unknown): [string, unknown][] {
  return isObject(object) ? Object.entries(object) : [];
}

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

export function assign<T extends object, S1>(target: T, source1: S1): T & S1;
export function assign<T extends object, S1, S2>(target: T, source1: S1, source2: S2): T & S1 & S2;
export function assign<T extends object>(target: T, ...sources: unknown[]): T;
export function assign(target: object, ...sources: unknown[]): object {
  return Object.assign(target, ...sources);
}

export function defaults<T extends object, S1>(target: T, source1: S1): T & S1;
export function defaults<T extends object, S1, S2>(
  target: T,
  source1: S1,
  source2: S2,
): T & S1 & S2;
export function defaults<T extends object>(target: T, ...sources: unknown[]): T;
export function defaults(target: Record<string, unknown>, ...sources: unknown[]): object {
  for (const source of sources) {
    if (!isObject(source)) {
      continue;
    }

    for (const key of Object.keys(source)) {
      if (!isUnsafeKey(key) && isUndefined(target[key])) {
        target[key] = (source as Record<string, unknown>)[key];
      }
    }
  }

  return target;
}

export const defaultsBy = <T>(value: Partial<T>, source: T): T => {
  return defaults({}, value, source) as T;
};

// oxlint-disable-next-line typescript/no-explicit-any
export function get<T = any>(object: unknown, path: PropertyPath): T;
export function get<T>(object: unknown, path: PropertyPath, defaultValue: T): T;
export function get(object: unknown, path: PropertyPath, defaultValue?: unknown): unknown {
  if (!isObject(object)) {
    return defaultValue;
  }

  if (!isPathArray(path) && Object.hasOwn(object, path)) {
    const direct = (object as Record<PropertyKey, unknown>)[path];

    return isUndefined(direct) ? defaultValue : direct;
  }

  const segments = toPathSegments(path);

  let current: unknown = object;

  for (const segment of segments) {
    if (isNil(current) || !isObject(current)) {
      return defaultValue;
    }

    current = (current as Record<PropertyKey, unknown>)[segment];
  }

  return isUndefined(current) ? defaultValue : current;
}

export const set = <T extends object>(object: T, path: PropertyPath, value: unknown): T => {
  if (!isObject(object)) {
    return object;
  }

  const segments = toPathSegments(path);

  if (segments.length === 0 || segments.some(isUnsafeKey)) {
    return object;
  }

  let current = object as Record<PropertyKey, unknown>;

  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index]!;
    const nextSegment = segments[index + 1]!;
    const existing = Object.hasOwn(current, segment) ? current[segment] : undefined;

    if (!isObject(existing)) {
      current[segment] = isIndexSegment(nextSegment) ? [] : {};
    }

    current = current[segment] as Record<PropertyKey, unknown>;
  }

  current[segments[segments.length - 1]!] = value;

  return object;
};

export const pick = <T extends object, K extends keyof T>(
  object: T | null | undefined,
  paths: readonly K[],
): Pick<T, K> => {
  const result = {} as Pick<T, K>;

  if (!isObject(object)) {
    return result;
  }

  for (const key of paths) {
    if (has(object, key)) {
      result[key] = object[key];
    }
  }

  return result;
};

export const omit = <T extends object, K extends keyof T>(
  object: T | null | undefined,
  paths: readonly K[],
): Omit<T, K> => {
  const result = {} as Record<string, unknown>;

  if (!isObject(object)) {
    return result as Omit<T, K>;
  }

  const excluded = new Set<PropertyKey>(paths);

  for (const key of Object.keys(object)) {
    if (!excluded.has(key)) {
      result[key] = (object as Record<string, unknown>)[key];
    }
  }

  return result as Omit<T, K>;
};

const mergeInto = (
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  seen = new WeakMap<object, Record<string, unknown>>(),
): Record<string, unknown> => {
  const existing = seen.get(source);
  if (existing) {
    return existing;
  }

  seen.set(source, target);

  for (const key of Object.keys(source)) {
    if (isUnsafeKey(key)) {
      continue;
    }

    const sourceValue = source[key];
    const targetValue = Object.hasOwn(target, key) ? target[key] : undefined;

    if (isUndefined(sourceValue)) {
      if (!has(target, key)) {
        target[key] = undefined;
      }

      continue;
    }

    if (isPlainObject(sourceValue)) {
      const base = isPlainObject(targetValue) ? targetValue : {};

      target[key] = mergeInto(base, sourceValue, seen);

      continue;
    }

    if (isArray(sourceValue)) {
      const base = isArray(targetValue) ? [...targetValue] : [];

      for (let index = 0; index < sourceValue.length; index += 1) {
        const item = sourceValue[index];

        if (isPlainObject(item) && isPlainObject(base[index])) {
          base[index] = mergeInto(base[index] as Record<string, unknown>, item, seen);
        } else if (!isUndefined(item)) {
          base[index] = item;
        }
      }

      target[key] = base;

      continue;
    }

    target[key] = sourceValue;
  }

  seen.delete(source);
  return target;
};

export function merge<T extends object, S1>(target: T, source1: S1): T & S1;
export function merge<T extends object, S1, S2>(target: T, source1: S1, source2: S2): T & S1 & S2;
export function merge<T extends object>(target: T, ...sources: unknown[]): T;
export function merge(target: Record<string, unknown>, ...sources: unknown[]): object {
  for (const source of sources) {
    if (isPlainObject(source)) {
      mergeInto(target, source);
    }
  }

  return target;
}
