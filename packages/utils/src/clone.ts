import { isObjectLike } from './guards';

const ERROR_PROPERTIES = ['name', 'message', 'cause', 'errors', 'stack'];
const isEnumerable = Object.prototype.propertyIsEnumerable;

export const cloneDeep = <T>(value: T): T => {
  if (!isObjectLike(value)) {
    return value;
  }

  const seen = new WeakMap<object, object>();
  const pending: { source: object; target: object; boxedString?: boolean }[] = [];

  const copy = (source: unknown): unknown => {
    if (!isObjectLike(source)) {
      return source;
    }

    const previous = seen.get(source);

    if (previous) {
      return previous;
    }

    const prototype: object | null = Object.getPrototypeOf(source);

    if (Array.isArray(source) || prototype === Object.prototype || prototype === null) {
      let target: object;

      if (Array.isArray(source)) {
        const array: unknown[] = [];
        array.length = source.length;
        target = array;
      } else {
        target = prototype === null ? (Object.create(null) as object) : {};
      }

      seen.set(source, target);
      pending.push({ source, target });

      return target;
    }

    let target: object;

    if (source instanceof Date) {
      target = new Date(source.getTime());
    } else if (source instanceof RegExp) {
      const regex = new RegExp(source.source, source.flags);
      regex.lastIndex = source.lastIndex;
      target = regex;
    } else if (
      source instanceof ArrayBuffer ||
      (typeof SharedArrayBuffer !== 'undefined' && source instanceof SharedArrayBuffer)
    ) {
      target = source.slice(0);
    } else if (ArrayBuffer.isView(source)) {
      const buffer = copy(source.buffer) as ArrayBufferLike;

      if (source instanceof DataView) {
        target = new DataView(buffer, source.byteOffset, source.byteLength);
      } else if (typeof Buffer !== 'undefined' && Buffer.isBuffer(source)) {
        target = Buffer.from(buffer, source.byteOffset, source.length);
      } else {
        const View = source.constructor as new (
          buffer: ArrayBufferLike,
          byteOffset: number,
          length: number,
        ) => ArrayBufferView;
        target = new View(
          buffer,
          source.byteOffset,
          (source as unknown as { length: number }).length,
        );
      }
    } else if (
      source instanceof WeakMap ||
      source instanceof WeakSet ||
      source instanceof Promise
    ) {
      // The contents of opaque native objects aren't available to clone.
      return source;
    } else {
      const boxedString = String.prototype.isPrototypeOf(source);

      if (source instanceof Map) {
        target = new Map();
      } else if (source instanceof Set) {
        target = new Set();
      } else {
        const boxed =
          Number.prototype.isPrototypeOf(source) ||
          Boolean.prototype.isPrototypeOf(source) ||
          boxedString ||
          prototype === BigInt.prototype ||
          prototype === Symbol.prototype;

        if (boxed) {
          target = Object.setPrototypeOf(Object(source.valueOf()), prototype) as object;
        } else if (source instanceof Error) {
          target = Object.setPrototypeOf(new Error(), prototype);
        } else {
          target = Object.create(prototype) as object;
        }
      }

      pending.push({ source, target, boxedString });
    }

    seen.set(source, target);

    return target;
  };

  const root = copy(value) as T;

  while (pending.length > 0) {
    const { source, target, boxedString } = pending.pop()!;

    if (source instanceof Map) {
      const map = target as Map<unknown, unknown>;

      for (const [key, item] of source) {
        map.set(copy(key), copy(item));
      }
    } else if (source instanceof Set) {
      const set = target as Set<unknown>;

      for (const item of source) {
        set.add(copy(item));
      }
    } else {
      const record = source as Record<PropertyKey, unknown>;
      const output = target as Record<PropertyKey, unknown>;

      const keys: PropertyKey[] = Object.keys(record);

      for (const key of Object.getOwnPropertySymbols(record)) {
        if (isEnumerable.call(record, key)) {
          keys.push(key);
        }
      }

      for (const key of keys) {
        if (boxedString && Object.getOwnPropertyDescriptor(output, key)?.configurable === false) {
          continue;
        }

        const item = copy(record[key]);

        if (key in output) {
          Object.defineProperty(output, key, {
            value: item,
            enumerable: true,
            configurable: true,
            writable: true,
          });
        } else {
          output[key] = item;
        }
      }

      if (source instanceof Error) {
        for (const key of ERROR_PROPERTIES) {
          if (Object.hasOwn(record, key) && !isEnumerable.call(record, key)) {
            Object.defineProperty(output, key, {
              value: copy(record[key]),
              configurable: true,
              writable: true,
            });
          }
        }
      }
    }
  }

  return root;
};
