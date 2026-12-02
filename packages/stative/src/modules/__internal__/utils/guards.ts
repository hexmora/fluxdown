// oxlint-disable-next-line typescript/no-explicit-any
type AnyFunction = (...args: any[]) => any;

export const isArray: typeof Array.isArray = Array.isArray;

export const isUndefined = (value: unknown): value is undefined => value === undefined;

export const isNil = (value: unknown): value is null | undefined =>
  value === null || value === undefined;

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

  if (prototype === null || prototype === Object.prototype) {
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

  return typeof candidate.name === 'string' && typeof candidate.message === 'string';
};
