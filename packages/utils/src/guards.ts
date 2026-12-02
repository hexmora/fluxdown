// oxlint-disable-next-line typescript/no-explicit-any
type AnyFunction = (...args: any[]) => any;

export const isArray: typeof Array.isArray = Array.isArray;

export const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

export const isUndefined = (value: unknown): value is undefined => value === undefined;

export const isNil = (value: unknown): value is null | undefined =>
  value === null || value === undefined;

export const isNumber = (value: unknown): value is number => typeof value === 'number';

export const isNaN = (value: unknown): boolean => isNumber(value) && Number.isNaN(value);

export const isSafeInteger = (value: unknown): value is number => Number.isSafeInteger(value);

export const isString = (value: unknown): value is string => typeof value === 'string';

export const isFunction = (value: unknown): value is AnyFunction => typeof value === 'function';

export const isObject = (value: unknown): value is object =>
  value !== null && (typeof value === 'object' || typeof value === 'function');

export const isObjectLike = (value: unknown): value is object =>
  value !== null && typeof value === 'object';

export const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!isObjectLike(value)) {
    return false;
  }

  const prototype: unknown = Object.getPrototypeOf(value);

  if (prototype === null) {
    return true;
  }

  let basePrototype: unknown = prototype;

  while (Object.getPrototypeOf(basePrototype) !== null) {
    basePrototype = Object.getPrototypeOf(basePrototype);
  }

  return prototype === basePrototype;
};

export const isError = (value: unknown): value is Error => {
  if (value instanceof Error) {
    return true;
  }

  if (!isObjectLike(value) || isPlainObject(value)) {
    return false;
  }

  const candidate = value as { name?: unknown; message?: unknown };

  return isString(candidate.name) && isString(candidate.message);
};

export const isEmpty = (value: unknown): boolean => {
  if (isNil(value)) {
    return true;
  }

  if (isArray(value) || isString(value)) {
    return value.length === 0;
  }

  if (value instanceof Map || value instanceof Set) {
    return value.size === 0;
  }

  if (isObjectLike(value)) {
    return Object.keys(value).length === 0;
  }

  return true;
};
