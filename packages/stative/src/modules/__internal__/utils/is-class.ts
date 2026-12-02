import { isFunction } from './guards';

// oxlint-disable-next-line typescript/no-explicit-any
type Class<T = any> = new (...args: any[]) => T;

export function isClass(value: unknown): value is Class {
  if (!isFunction(value)) {
    return false;
  }

  const prototype: unknown = value.prototype;

  if (!prototype) {
    return false;
  }

  if (/^class\s/.test(String(value))) {
    return true;
  }

  const names = Object.getOwnPropertyNames(prototype);

  return names.length > 1;
}
