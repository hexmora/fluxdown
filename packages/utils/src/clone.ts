import { isArray, isObjectLike, isPlainObject } from './guards';

const cloneValue = (value: unknown, seen: WeakMap<object, unknown>): unknown => {
  if (!isObjectLike(value)) {
    return value;
  }

  if (seen.has(value)) {
    return seen.get(value);
  }

  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (value instanceof RegExp) {
    const cloned = new RegExp(value.source, value.flags);

    cloned.lastIndex = value.lastIndex;

    return cloned;
  }

  if (value instanceof ArrayBuffer) {
    return value.slice(0);
  }

  if (ArrayBuffer.isView(value)) {
    const bufferCopy = value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
    const ViewCtor = value.constructor as new (buffer: ArrayBufferLike) => ArrayBufferView;

    return new ViewCtor(bufferCopy);
  }

  if (isArray(value)) {
    const cloned: unknown[] = [];

    seen.set(value, cloned);

    for (let index = 0; index < value.length; index += 1) {
      cloned[index] = cloneValue(value[index], seen);
    }

    return cloned;
  }

  if (value instanceof Map) {
    const cloned = new Map<unknown, unknown>();

    seen.set(value, cloned);

    for (const [entryKey, entryValue] of value.entries()) {
      cloned.set(cloneValue(entryKey, seen), cloneValue(entryValue, seen));
    }

    return cloned;
  }

  if (value instanceof Set) {
    const cloned = new Set<unknown>();

    seen.set(value, cloned);

    for (const item of value.values()) {
      cloned.add(cloneValue(item, seen));
    }

    return cloned;
  }

  const prototype = Object.getPrototypeOf(value) as object | null;
  const cloned = (
    prototype === null ? Object.create(null) : isPlainObject(value) ? {} : Object.create(prototype)
  ) as Record<string, unknown>;

  seen.set(value, cloned);

  const source = value as Record<string, unknown>;

  for (const key of Object.keys(source)) {
    cloned[key] = cloneValue(source[key], seen);
  }

  return cloned;
};

export const cloneDeep = <T>(value: T): T => {
  return cloneValue(value, new WeakMap()) as T;
};
